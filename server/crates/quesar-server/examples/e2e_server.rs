//! The server the browser suite drives (`e2e/server/`, `bun run test:e2e:server`):
//! the real router over a new, migrated, throwaway database, with a scripted model in
//! place of a provider. An example is never part of a release build.
//!
//! Reads the same variables as the server, plus `TEST_DATABASE_URL`.

use std::net::SocketAddr;
use std::path::Path;
use std::sync::Arc;

use quesar_auth::SystemClock;
use quesar_auth::deletion::BoxFuture;
use quesar_contract::console::LlmStatus;
use quesar_db::test_support::TestDatabase;
use quesar_server::Config;
use quesar_server::api::{PublicServices, SignedInServices, functions};
use quesar_server::auth::{AuthServices, check_schema};
use quesar_server::config::Environment;
use quesar_server::router::router_with_services;
use quesar_services::llm::{CompleteRequest, Completion, LlmClient, LlmError};
use tokio::signal::unix::{SignalKind, signal};

/// Answers every request with a fixed text; a turn containing `FAIL` fails.
struct Scripted;

impl LlmClient for Scripted {
    fn status(&self) -> LlmStatus {
        LlmStatus {
            configured: true,
            provider: Some("xai"),
            model: Some("scripted"),
        }
    }

    fn complete(&self, request: CompleteRequest) -> BoxFuture<'_, Result<Completion, LlmError>> {
        let failing = request
            .turns
            .last()
            .is_some_and(|turn| turn.content.contains("FAIL"));
        Box::pin(async move {
            if failing {
                return Err(LlmError::Provider("The scripted model failed.".to_owned()));
            }
            Ok(Completion {
                provider: "xai",
                model: "scripted",
                text: "A scripted reply.".to_owned(),
                input_tokens: Some(11),
                output_tokens: Some(7),
            })
        })
    }
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let config = Config::from_env(Environment::from_process())?;
    let db = TestDatabase::create().await;
    quesar_db::migrate(&db.pool, Path::new("migrations")).await?;
    check_schema(&db.pool).await?;
    let auth = AuthServices::build(db.pool.clone(), &config, Arc::new(SystemClock))?;
    let public = PublicServices::build(&config)?;
    let mut signed_in = SignedInServices::build(&config);
    signed_in.llm = Arc::new(Scripted);
    let app = router_with_services(&config, Some(auth), public, signed_in, functions());

    let listener = tokio::net::TcpListener::bind(config.listen).await?;
    let mut terminate = signal(SignalKind::terminate())?;
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(async move {
        tokio::select! {
            _ = terminate.recv() => {}
            _ = tokio::signal::ctrl_c() => {}
        }
    })
    .await?;
    db.cleanup().await;
    Ok(())
}
