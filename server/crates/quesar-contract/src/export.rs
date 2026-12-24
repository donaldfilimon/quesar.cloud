//! The TypeScript rendering of the contract, compared byte for byte with
//! `src/lib/api/generated/` by `tests/drift.rs`.

use ts_rs::{Config, TS};

use crate::{
    Done, ErrorBody, False, NoInput, Outcome, Refusal, ServerFunction, True,
    billing::{
        BillingPlan, BillingPlansResult, BillingReason, CheckoutResult, CreateCheckout,
        CreateCheckoutInput, GetBillingPlans,
    },
    commerce::{
        AdminSettleCommerceOrder, CancelCommerceOrder, CancelCommerceOrderInput, CommerceCurrency,
        CommerceOrder, CommerceOrderStatus, CommerceProduct, CommerceReadiness, CommerceStorage,
        CreatePilotOrder, CreatePilotOrderInput, GetCommerceReadiness, ListCommerceOrders,
        PaymentMode, SettleCommerceOrderInput,
    },
    connections::{
        ConnectionReason, WorkspaceConnection, WorkspaceConnections, WorkspaceDisconnected,
        WorkspaceFile, WorkspaceFileKind, WorkspaceFiles, WorkspaceProvider, WorkspaceSource,
    },
    console::{
        AcceptConsent, AcceptConsentInput, AdminAudits, AdminAuditsInput, AdminDeleteAudit,
        AdminInquiries, AdminReadAudit, AdminReason, AdminStatus, AdminTelemetry, AskDesk,
        AskDeskInput, AskPersona, AskPersonaInput, AuditContent, AuditOpened, AuditPolicy,
        AuditReason, AuditReceipt, AuditRecord, AuditSummary, CatalogHit, ChatConsent, ChatReason,
        ChatReply, ChatRole, ChatTurn, ConsentAccepted, ConsentReason, ConsoleStatus, Conversion,
        DeleteMyAudit, DeskAnswer, DeskId, EventCounts, GetAdminStatus, GetConsoleStatus,
        GetMyUsage, GetTelemetry, IdInput, InquiryRow, ListAudits, ListInquiries, ListMyAudits,
        LlmStatus, PageInput, PersonaId, ReadAuditInput, ReadMyAudit, ReasonedInput, SendChat,
        SendChatInput, TelemetrySummary, Usage, UsageDay, UsageGroup, WithdrawConsent,
    },
    conversations::{
        ChatSurface, ConversationDeleted, ConversationMatches, ConversationMessage,
        ConversationOpened, ConversationReason, ConversationRecord, ConversationSummary,
        Conversations, DeleteConversation, FileConversation, FileConversationInput,
        ListConversations, ListConversationsInput, ReadConversation, SearchConversations,
        SearchConversationsInput,
    },
    inquiries::{
        GetTurnstileConfig, InquiryCode, InquiryField, InquiryResult, SendInquiry,
        SendInquiryInput, TurnstileConfig,
    },
    profile::{GetProfile, ProfileRecord},
    quasar::GetQuasarDefaultOrigin,
    studio::{
        ActionId, AgentDocument, AgentTool, ApiKeyCreated, ApiKeySummary, ArtifactDocument,
        ArtifactFormat, CreateApiKey, CreateApiKeyInput, DeleteStudio, DocumentContent,
        DocumentKind, DocumentSummary, DraftFailure, DraftInterface, DraftInterfaceInput,
        DraftReason, ExperimentDocument, ExperimentRun, FeedItem, FeedSource, InterfaceData,
        InterfaceDataRead, InterfaceDocument, InterfaceDraft, InterfaceNode, KeyReason, LabReason,
        ListApiKeys, ListStudio, MetricSource, ProjectDocument, RateLab, RateLabInput,
        ReadInterfaceData, ReadStudio, ReadStudioInput, RevokeApiKey, Revoked, RunLab, RunLabInput,
        SaveStudio, SaveStudioInput, Step, StepStudio, StepStudioInput, StudioDocument, StudioList,
        StudioOpened, StudioReason, Tone,
    },
    workspace::{AddNote, AddNoteInput, DeleteNote, DeleteNoteInput, FieldNote, ListNotes},
};

/// Defaults, never the environment: the export must not depend on `TS_RS_*`.
fn cfg() -> Config {
    Config::new()
}

/// One line of `ServerFunctions`: the wire name and the TypeScript type names.
struct Entry {
    name: &'static str,
    input: String,
    result: String,
}

fn entry<F: ServerFunction>() -> Entry {
    Entry {
        name: F::NAME,
        input: <F::Input as TS>::name(&cfg()),
        result: <F::Output as TS>::name(&cfg()),
    }
}

/// Every server function in the contract, in declaration order.
fn functions() -> Vec<Entry> {
    vec![
        entry::<SendInquiry>(),
        entry::<GetTurnstileConfig>(),
        entry::<GetQuasarDefaultOrigin>(),
        entry::<GetCommerceReadiness>(),
        entry::<CreatePilotOrder>(),
        entry::<ListCommerceOrders>(),
        entry::<CancelCommerceOrder>(),
        entry::<AdminSettleCommerceOrder>(),
        entry::<ListNotes>(),
        entry::<AddNote>(),
        entry::<DeleteNote>(),
        entry::<GetProfile>(),
        entry::<GetBillingPlans>(),
        entry::<CreateCheckout>(),
        entry::<GetConsoleStatus>(),
        entry::<AcceptConsent>(),
        entry::<WithdrawConsent>(),
        entry::<SendChat>(),
        entry::<GetMyUsage>(),
        entry::<ListMyAudits>(),
        entry::<ReadMyAudit>(),
        entry::<DeleteMyAudit>(),
        entry::<GetAdminStatus>(),
        entry::<ListAudits>(),
        entry::<AdminReadAudit>(),
        entry::<AdminDeleteAudit>(),
        entry::<GetTelemetry>(),
        entry::<ListInquiries>(),
        entry::<AskPersona>(),
        entry::<AskDesk>(),
        entry::<ListConversations>(),
        entry::<ReadConversation>(),
        entry::<FileConversation>(),
        entry::<DeleteConversation>(),
        entry::<SearchConversations>(),
        entry::<ListStudio>(),
        entry::<ReadStudio>(),
        entry::<SaveStudio>(),
        entry::<StepStudio>(),
        entry::<DeleteStudio>(),
        entry::<DraftInterface>(),
        entry::<ReadInterfaceData>(),
        entry::<RunLab>(),
        entry::<RateLab>(),
        entry::<ListApiKeys>(),
        entry::<CreateApiKey>(),
        entry::<RevokeApiKey>(),
    ]
}

/// The wire names of every function, for the name-format test.
pub fn function_names() -> Vec<&'static str> {
    functions().iter().map(|e| e.name).collect()
}

fn one<T: TS + 'static>(out: &mut Vec<(String, String)>) {
    let name = <T as TS>::ident(&cfg());
    let body = <T as TS>::export_to_string(&cfg())
        .unwrap_or_else(|e| format!("// export of {name} failed: {e}\n"));
    out.push((format!("{name}.ts"), body));
}

fn index(entries: &[Entry], type_files: &[(String, String)]) -> String {
    let mut s = String::from(
        "// This file was generated by quesar-contract. Do not edit it by hand.\n\
         // Regenerate: GEN_CONTRACT_TYPES=1 cargo test -p quesar-contract --test drift\n\n",
    );
    for (file, _) in type_files {
        let ty = file.trim_end_matches(".ts");
        s.push_str(&format!("import type {{ {ty} }} from \"./{ty}\";\n"));
    }
    s.push('\n');
    for (file, _) in type_files {
        let ty = file.trim_end_matches(".ts");
        s.push_str(&format!("export type {{ {ty} }};\n"));
    }
    s.push_str("\n/** Every server function: its input and its result, keyed by wire name. */\n");
    s.push_str("export interface ServerFunctions {\n");
    for e in entries {
        s.push_str(&format!(
            "  \"{}\": {{ input: {}; result: {} }};\n",
            e.name, e.input, e.result
        ));
    }
    s.push_str("}\n\nexport type ServerFunctionName = keyof ServerFunctions;\n");
    s
}

/// All generated files as `(file name, contents)`, `index.ts` last.
pub fn files() -> Vec<(String, String)> {
    let mut out = Vec::new();
    one::<ErrorBody>(&mut out);
    one::<NoInput>(&mut out);
    one::<SendInquiryInput>(&mut out);
    one::<InquiryField>(&mut out);
    one::<InquiryCode>(&mut out);
    one::<InquiryResult>(&mut out);
    one::<TurnstileConfig>(&mut out);
    one::<PaymentMode>(&mut out);
    one::<CommerceStorage>(&mut out);
    one::<CommerceReadiness>(&mut out);
    one::<CommerceProduct>(&mut out);
    one::<CommerceCurrency>(&mut out);
    one::<CommerceOrderStatus>(&mut out);
    one::<CommerceOrder>(&mut out);
    one::<CreatePilotOrderInput>(&mut out);
    one::<CancelCommerceOrderInput>(&mut out);
    one::<SettleCommerceOrderInput>(&mut out);
    one::<AddNoteInput>(&mut out);
    one::<DeleteNoteInput>(&mut out);
    one::<FieldNote>(&mut out);
    one::<ProfileRecord>(&mut out);
    one::<BillingPlan>(&mut out);
    one::<BillingReason>(&mut out);
    one::<BillingPlansResult>(&mut out);
    one::<CreateCheckoutInput>(&mut out);
    one::<CheckoutResult>(&mut out);
    one::<True>(&mut out);
    one::<Done>(&mut out);
    one::<Refusal<String>>(&mut out);
    one::<Outcome<String, String>>(&mut out);
    one::<ChatRole>(&mut out);
    one::<ChatTurn>(&mut out);
    one::<AuditContent>(&mut out);
    one::<LlmStatus>(&mut out);
    one::<ChatConsent>(&mut out);
    one::<AuditPolicy>(&mut out);
    one::<ConsoleStatus>(&mut out);
    one::<AcceptConsentInput>(&mut out);
    one::<ConsentReason>(&mut out);
    one::<ConsentAccepted>(&mut out);
    one::<SendChatInput>(&mut out);
    one::<ChatReason>(&mut out);
    one::<AuditReceipt>(&mut out);
    one::<ChatReply>(&mut out);
    one::<AuditSummary>(&mut out);
    one::<AuditRecord>(&mut out);
    one::<ReadAuditInput>(&mut out);
    one::<IdInput>(&mut out);
    one::<AuditReason>(&mut out);
    one::<AuditOpened>(&mut out);
    one::<UsageGroup>(&mut out);
    one::<UsageDay>(&mut out);
    one::<Usage>(&mut out);
    one::<DeskId>(&mut out);
    one::<PersonaId>(&mut out);
    one::<CatalogHit>(&mut out);
    one::<AskPersonaInput>(&mut out);
    one::<AskDeskInput>(&mut out);
    one::<DeskAnswer>(&mut out);
    one::<AdminStatus>(&mut out);
    one::<AdminReason>(&mut out);
    one::<AdminAuditsInput>(&mut out);
    one::<AdminAudits>(&mut out);
    one::<ReasonedInput>(&mut out);
    one::<EventCounts>(&mut out);
    one::<Conversion>(&mut out);
    one::<TelemetrySummary>(&mut out);
    one::<AdminTelemetry>(&mut out);
    one::<PageInput>(&mut out);
    one::<InquiryRow>(&mut out);
    one::<AdminInquiries>(&mut out);
    one::<ChatSurface>(&mut out);
    one::<ConversationSummary>(&mut out);
    one::<ConversationMessage>(&mut out);
    one::<ConversationRecord>(&mut out);
    one::<ConversationReason>(&mut out);
    one::<Conversations>(&mut out);
    one::<ConversationMatches>(&mut out);
    one::<ConversationOpened>(&mut out);
    one::<ConversationDeleted>(&mut out);
    one::<ListConversationsInput>(&mut out);
    one::<FileConversationInput>(&mut out);
    one::<SearchConversationsInput>(&mut out);
    one::<False>(&mut out);
    one::<WorkspaceProvider>(&mut out);
    one::<ConnectionReason>(&mut out);
    one::<WorkspaceConnection>(&mut out);
    one::<WorkspaceConnections>(&mut out);
    one::<WorkspaceDisconnected>(&mut out);
    one::<WorkspaceFileKind>(&mut out);
    one::<WorkspaceSource>(&mut out);
    one::<WorkspaceFile>(&mut out);
    one::<WorkspaceFiles>(&mut out);
    one::<DocumentKind>(&mut out);
    one::<Tone>(&mut out);
    one::<InterfaceNode>(&mut out);
    one::<InterfaceDocument>(&mut out);
    one::<AgentDocument>(&mut out);
    one::<ArtifactFormat>(&mut out);
    one::<ArtifactDocument>(&mut out);
    one::<ProjectDocument>(&mut out);
    one::<ExperimentRun>(&mut out);
    one::<ExperimentDocument>(&mut out);
    one::<DocumentContent>(&mut out);
    one::<DocumentSummary>(&mut out);
    one::<StudioDocument>(&mut out);
    one::<StudioReason>(&mut out);
    one::<StudioList>(&mut out);
    one::<StudioOpened>(&mut out);
    one::<ReadStudioInput>(&mut out);
    one::<SaveStudioInput>(&mut out);
    one::<Step>(&mut out);
    one::<StepStudioInput>(&mut out);
    one::<DraftInterfaceInput>(&mut out);
    one::<DraftFailure>(&mut out);
    one::<DraftReason>(&mut out);
    one::<InterfaceDraft>(&mut out);
    one::<FeedItem>(&mut out);
    one::<InterfaceData>(&mut out);
    one::<InterfaceDataRead>(&mut out);
    one::<RunLabInput>(&mut out);
    one::<LabReason>(&mut out);
    one::<RateLabInput>(&mut out);
    one::<ApiKeySummary>(&mut out);
    one::<CreateApiKeyInput>(&mut out);
    one::<KeyReason>(&mut out);
    one::<ApiKeyCreated>(&mut out);
    one::<Revoked>(&mut out);
    one::<MetricSource>(&mut out);
    one::<FeedSource>(&mut out);
    one::<ActionId>(&mut out);
    one::<AgentTool>(&mut out);
    let idx = index(&functions(), &out);
    out.push(("index.ts".to_string(), idx));
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn valid_name(name: &str) -> bool {
        let Some((module, function)) = name.split_once('.') else {
            return false;
        };
        let part = |s: &str| {
            let mut chars = s.chars();
            chars.next().is_some_and(|c| c.is_ascii_lowercase())
                && chars.all(|c| c.is_ascii_alphanumeric())
        };
        part(module) && part(function)
    }

    #[test]
    fn function_names_are_well_formed_and_unique() {
        let names = function_names();
        assert_eq!(names.len(), 43);
        for name in &names {
            assert!(valid_name(name), "bad function name {name}");
        }
        let mut sorted = names.clone();
        sorted.sort_unstable();
        sorted.dedup();
        assert_eq!(sorted.len(), names.len(), "duplicate function name");
    }

    #[test]
    fn name_checker_rejects_malformed_names() {
        for bad in ["", "a", "a.", ".b", "A.b", "a.B", "a.b.c", "a-b.c", "1a.b"] {
            assert!(!valid_name(bad), "{bad} should be rejected");
        }
    }

    #[test]
    fn index_lists_every_function() {
        let (_, index) = files().into_iter().find(|(n, _)| n == "index.ts").unwrap();
        for name in function_names() {
            assert!(
                index.contains(&format!("\"{name}\"")),
                "{name} missing from index.ts"
            );
        }
    }
}
