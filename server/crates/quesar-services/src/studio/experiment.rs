//! The lab: one prompt sent to two or three of the owner's agents. Replies,
//! timings and failures are recorded here and cannot be edited afterwards; the
//! owner adds only a preference and notes. Every run is an ordinary audited
//! model call.

use std::time::Instant;

use futures_util::future::try_join_all;
use quesar_auth::AuthError;
use quesar_contract::console::{ChatRole, ChatTurn};
use quesar_contract::studio::{
    DocumentContent, DocumentKind, ExperimentDocument, ExperimentRun, LabReason, StudioOpened,
    StudioReason, StudioResult,
};
use quesar_contract::{False, Outcome, Refusal, True};

use super::content::to_json;
use super::documents::{Save, missing};
use crate::console::{AGENT_PROMPT, Console, Exchange, iso};
use crate::text::{is_js_whitespace, js_trim, utf16_prefix};

type LabResult = Outcome<StudioOpened, LabReason>;

fn from_studio(refusal: Refusal<StudioReason>) -> LabResult {
    Outcome::refuse(LabReason::Studio(refusal.reason), refusal.message)
}

fn title(prompt: &str) -> String {
    let words: Vec<&str> = prompt
        .split(is_js_whitespace)
        .filter(|word| !word.is_empty())
        .collect();
    js_trim(utf16_prefix(&words.join(" "), 80)).to_owned()
}

impl Console<'_> {
    pub async fn run_experiment(
        &self,
        user_id: &str,
        prompt: &str,
        agent_ids: &[String],
        project_id: Option<&str>,
    ) -> Result<LabResult, AuthError> {
        let mut agents = Vec::new();
        for id in agent_ids {
            if agents.iter().any(|(seen, _)| seen == id) {
                continue;
            }
            match self.read_agent(user_id, id).await? {
                Outcome::Done(agent) => agents.push((id.clone(), agent)),
                Outcome::Refused(refusal) => return Ok(from_studio(refusal)),
            }
        }
        if agents.len() < 2 {
            return Ok(Outcome::refuse(
                LabReason::Studio(StudioReason::Invalid),
                "Choose at least two different agents.",
            ));
        }

        let results = try_join_all(agents.iter().map(|(_, agent)| async {
            let started = Instant::now();
            let exchange = Exchange {
                prompt: format!("{AGENT_PROMPT}\n\n{}", agent.instructions),
                turns: vec![ChatTurn {
                    role: ChatRole::User,
                    content: prompt.to_owned(),
                }],
                max_tokens: Some(900),
                instructions: Some(agent.instructions.clone()),
                ..Exchange::default()
            };
            let result = self.chat(user_id, exchange).await?;
            let elapsed = u64::try_from(started.elapsed().as_millis()).unwrap_or(u64::MAX);
            Ok::<_, AuthError>((result, elapsed))
        }))
        .await?;

        let mut runs = Vec::new();
        let mut refusals = Vec::new();
        for ((agent_id, agent), (result, elapsed_ms)) in agents.into_iter().zip(results) {
            let agent_title = agent.title;
            runs.push(match result {
                Outcome::Done(reply) => ExperimentRun::Answered {
                    agent_id,
                    agent_title,
                    elapsed_ms,
                    ok: True,
                    reply: reply.text,
                    model: format!("{} / {}", reply.provider, reply.model),
                    audit_id: reply.audit.id,
                },
                Outcome::Refused(refusal) => {
                    refusals.push((refusal.reason, refusal.message.clone()));
                    ExperimentRun::Failed {
                        agent_id,
                        agent_title,
                        elapsed_ms,
                        ok: False,
                        message: refusal.message,
                    }
                }
            });
        }
        // Nothing answered: there is no experiment to keep, only the reason.
        if refusals.len() == runs.len()
            && let Some((reason, message)) = refusals.into_iter().next()
        {
            return Ok(Outcome::refuse(LabReason::Chat(reason), message));
        }

        let content = DocumentContent::Experiment(ExperimentDocument {
            title: title(prompt),
            prompt: prompt.to_owned(),
            ran_at: iso(self.now()),
            runs,
            preferred: None,
            notes: String::new(),
        });
        let saved = self.save_experiment(user_id, None, project_id, &content);
        Ok(match saved.await? {
            Outcome::Done(opened) => Outcome::Done(opened),
            Outcome::Refused(refusal) => from_studio(refusal),
        })
    }

    async fn save_experiment(
        &self,
        user_id: &str,
        current: Option<(&str, i32)>,
        project_id: Option<&str>,
        content: &DocumentContent,
    ) -> Result<StudioResult, AuthError> {
        let content = to_json(content)
            .and_then(|text| serde_json::from_str(&text))
            .unwrap_or_default();
        let save = Save {
            kind: DocumentKind::Experiment,
            current,
            project_id,
            content,
        };
        self.save_document(user_id, save).await
    }

    /// Changes the preference and the notes; everything else is what the
    /// server recorded.
    pub async fn rate_experiment(
        &self,
        user_id: &str,
        (id, head): (&str, i32),
        project_id: Option<&str>,
        preferred: Option<String>,
        notes: String,
    ) -> Result<StudioResult, AuthError> {
        let opened = match self
            .read_document(user_id, DocumentKind::Experiment, id)
            .await?
        {
            Outcome::Done(opened) => opened,
            Outcome::Refused(refusal) => return Ok(Outcome::Refused(refusal)),
        };
        let DocumentContent::Experiment(recorded) = opened.document.body else {
            return Ok(missing());
        };
        let content = DocumentContent::Experiment(ExperimentDocument {
            preferred,
            notes,
            ..recorded
        });
        self.save_experiment(user_id, Some((id, head)), project_id, &content)
            .await
    }
}
