//! `/api/fn/commerce.*` and account deletion over a stand-in `wdbx`.

mod common;
#[path = "../../quesar-services/tests/support/wdbx.rs"]
mod wdbx;

use std::fs;
use std::time::Duration;

use axum::http::StatusCode;
use common::{Harness, KEY, PASSWORD, Reply};
use serde_json::{Value, json};
use wdbx::Host;

const CREATE: &str = "commerce.createPilotOrder";
const LIST: &str = "commerce.listCommerceOrders";
const CANCEL: &str = "commerce.cancelCommerceOrder";
const SETTLE: &str = "commerce.adminSettleCommerceOrder";
const A: &str = "6f1c3c1e-0f5e-4c57-9d0a-3f1a51a0b001";
const B: &str = "6f1c3c1e-0f5e-4c57-9d0a-3f1a51a0b002";

async fn start(host: &Host) -> Harness {
    let paths = host.variables();
    let mut all = vec![
        ("APP_ENCRYPTION_KEY", KEY),
        ("DATABASE_URL", "postgres://configured"),
        ("ADMIN_EMAILS", "boss@example.com"),
    ];
    all.extend(paths.iter().map(|(name, value)| (*name, value.as_str())));
    Harness::with(&all).await
}

async fn sign_up(h: &Harness, email: &str) -> String {
    h.sign_up(email).await.session_cookie().unwrap()
}

/// Signs up the allowlisted address and links it a verified Google account.
async fn admin(h: &Harness) -> String {
    let cookie = sign_up(h, "boss@example.com").await;
    for statement in [
        r#"insert into account (id, "accountId", "providerId", "userId", "createdAt", "updatedAt")
           select 'link', 'g-1', 'google', id, now(), now() from "user" where email = 'boss@example.com'"#,
        "insert into oauth_email_verifications (account_id, email) values ('link', 'boss@example.com')",
    ] {
        sqlx::query(statement).execute(&h.db.pool).await.unwrap();
    }
    cookie
}

fn assert_refused(reply: &Reply, status: StatusCode, name: &str, code: &str) {
    assert_eq!(reply.status, status, "{}", reply.text());
    let error = &reply.json()["error"];
    assert_eq!(
        (&error["name"], &error["code"]),
        (&json!(name), &json!(code))
    );
}

fn key(key: &str) -> Value {
    json!({ "idempotencyKey": key })
}

async fn delete(h: &Harness, cookie: &str) -> Reply {
    let body = json!({ "password": PASSWORD });
    h.post("/delete-account", &body, &[("cookie", cookie)])
        .await
}

#[tokio::test]
async fn a_buyer_creates_lists_and_cancels_only_their_own() {
    let host = Host::new("fake_wdbx_server");
    let h = start(&host).await;
    let ready = h
        .result("", "commerce.getCommerceReadiness", json!(null))
        .await;
    assert_eq!(ready["configured"], true);
    let (ada, bob) = (
        sign_up(&h, "ada@example.com").await,
        sign_up(&h, "bob@example.com").await,
    );
    assert_eq!(h.result(&ada, LIST, json!(null)).await, json!([]));
    let order = h.result(&ada, CREATE, key(A)).await;
    let id = order["id"].as_str().unwrap();
    assert_eq!(order["amountMinor"], 250_000);
    assert_eq!(order["currency"], "USD");
    assert_eq!(order["product"], "pilot");
    assert_eq!(order["status"], "awaiting_payment");
    assert_eq!(order["paidAt"], Value::Null);
    assert_eq!(h.result(&ada, CREATE, key(A)).await, order);
    assert_eq!(h.result(&ada, LIST, json!(null)).await, json!([order]));
    assert_eq!(h.result(&bob, LIST, json!(null)).await, json!([]));

    let which = json!({ "orderId": id });
    let conflict = (StatusCode::CONFLICT, "ConflictError", "INVOICE_UNAVAILABLE");
    for (cookie, input) in [
        (&bob, which.clone()),
        (&ada, json!({ "orderId": B })),
        (&ada, json!({ "orderId": id.to_uppercase() })),
    ] {
        let reply = h.call(cookie, CANCEL, input).await;
        assert_refused(&reply, conflict.0, conflict.1, conflict.2);
    }
    let cancelled = h.result(&ada, CANCEL, which).await;
    assert_eq!(cancelled["status"], "cancelled");
    h.finish().await;
}

#[tokio::test]
async fn input_is_strict_and_a_session_is_required() {
    let host = Host::new("fake_wdbx_server");
    let h = start(&host).await;
    let ada = sign_up(&h, "ada@example.com").await;
    for (name, input) in [
        (CREATE, json!(null)),
        (CREATE, key("not-a-uuid")),
        (CREATE, json!({ "idempotencyKey": A, "amountMinor": 1 })),
        (CANCEL, json!({ "orderId": "../x" })),
        (CANCEL, json!({})),
    ] {
        let reply = h.call(&ada, name, input).await;
        assert_refused(
            &reply,
            StatusCode::BAD_REQUEST,
            "ValidationError",
            "INVALID_BODY",
        );
    }
    for name in [CREATE, LIST, CANCEL, SETTLE] {
        let reply = h.call("", name, key(A)).await;
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED, "{name}");
    }
    assert_eq!(host.invoices(), 0);
    h.finish().await;
}

#[tokio::test]
async fn only_an_administrator_settles() {
    let host = Host::new("fake_wdbx_server");
    let h = start(&host).await;
    let ada = sign_up(&h, "ada@example.com").await;
    let boss = admin(&h).await;
    let id = h.result(&ada, CREATE, key(A)).await["id"].clone();
    let payment = |reference: &str| json!({ "orderId": id, "paymentReference": reference });

    // Before the input is looked at.
    for input in [payment("wire-1"), json!({ "nonsense": true })] {
        let reply = h.call(&ada, SETTLE, input).await;
        assert_refused(
            &reply,
            StatusCode::FORBIDDEN,
            "ForbiddenError",
            "ADMIN_REQUIRED",
        );
    }
    assert_refused(
        &h.call(&boss, SETTLE, payment(" x ")).await,
        StatusCode::BAD_REQUEST,
        "ValidationError",
        "INVALID_PAYMENT_REFERENCE",
    );
    let paid = h.result(&boss, SETTLE, payment("wire-1")).await;
    assert_eq!(paid["status"], "paid");
    assert_eq!(h.result(&boss, SETTLE, payment("wire-1")).await, paid);
    assert_refused(
        &h.call(&boss, SETTLE, payment("wire-2")).await,
        StatusCode::CONFLICT,
        "ConflictError",
        "INVOICE_UNAVAILABLE",
    );
    // The buyer is not told how it was paid.
    let list = h.result(&ada, LIST, json!(null)).await;
    assert_eq!(list, json!([paid]));
    assert!(!list.to_string().contains("wire-1"));
    h.finish().await;
}

#[tokio::test]
async fn an_unconfigured_host_says_so() {
    let host = Host::new("fake_wdbx_server");
    let paths = host.variables();
    let paths: Vec<_> = paths.iter().map(|(n, v)| (*n, v.as_str())).collect();
    for variables in [vec![("APP_ENCRYPTION_KEY", KEY)], paths] {
        let h = Harness::with(&variables).await;
        let ada = sign_up(&h, "ada@example.com").await;
        for (name, input) in [(CREATE, key(A)), (LIST, json!(null))] {
            assert_refused(
                &h.call(&ada, name, input).await,
                StatusCode::SERVICE_UNAVAILABLE,
                "UnavailableError",
                "COMMERCE_NOT_CONFIGURED",
            );
        }
        h.finish().await;
    }
}

#[tokio::test]
async fn ledger_failures_carry_a_code_and_no_detail() {
    let host = Host::new("fake_wdbx_server");
    let h = start(&host).await;
    let ada = sign_up(&h, "ada@example.com").await;
    let unavailable = |reply: &Reply, code| {
        let status = StatusCode::SERVICE_UNAVAILABLE;
        assert_refused(reply, status, "UnavailableError", code);
    };
    host.fail("commit", "refused", 8);
    unavailable(&h.call(&ada, CREATE, key(A)).await, "COMMERCE_UNCONFIRMED");
    host.fail("inspect", "refused", 1);
    unavailable(&h.call(&ada, CREATE, key(A)).await, "LEDGER_UNAVAILABLE");
    let lock = host.root().join(".creation-lock");
    fs::create_dir(&lock).unwrap();
    unavailable(&h.call(&ada, CREATE, key(A)).await, "COMMERCE_BUSY");
    fs::remove_dir(lock).unwrap();

    host.fail("inspect", "foreign", 1);
    let reply = h.call(&ada, LIST, json!(null)).await;
    assert_refused(
        &reply,
        StatusCode::INTERNAL_SERVER_ERROR,
        "InternalError",
        "INTERNAL",
    );
    assert!(!reply.text().contains("WDBX"), "{}", reply.text());
    h.finish().await;
}

#[tokio::test]
async fn the_21st_create_in_an_hour_is_refused() {
    let host = Host::new("fake_wdbx_server");
    let h = start(&host).await;
    let ada = sign_up(&h, "ada@example.com").await;
    for _ in 0..20 {
        h.result(&ada, CREATE, key(A)).await;
    }
    let reply = h.call(&ada, CREATE, key(A)).await;
    assert_eq!(reply.status, StatusCode::TOO_MANY_REQUESTS);
    h.finish().await;
}

#[tokio::test]
async fn deleting_an_account_unlinks_its_invoices_first() {
    let host = Host::new("fake_wdbx_server");
    let h = start(&host).await;
    let ada = sign_up(&h, "ada@example.com").await;
    let id = h.result(&ada, CREATE, key(A)).await["id"].clone();

    // Unlinking fails: nothing at all is deleted.
    host.fail("inspect", "refused", 1);
    let reply = delete(&h, &ada).await;
    assert_refused(
        &reply,
        StatusCode::SERVICE_UNAVAILABLE,
        "AuthError",
        "DELETION_UNAVAILABLE",
    );
    let list = h.result(&ada, LIST, json!(null)).await;
    assert_eq!(list.as_array().unwrap().len(), 1);

    let reply = delete(&h, &ada).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    assert_eq!(host.invoices(), 1);
    // Created, then unlinked.
    assert_eq!(host.journal(id.as_str().unwrap()).len(), 2);
    let users: i64 = sqlx::query_scalar(r#"select count(*) from "user""#)
        .fetch_one(&h.db.pool)
        .await
        .unwrap();
    assert_eq!(users, 0);
    h.finish().await;
}

#[tokio::test(flavor = "multi_thread")]
async fn a_request_that_goes_away_still_finishes() {
    let host = Host::new("fake_wdbx_server");
    let h = start(&host).await;
    let ada = sign_up(&h, "ada@example.com").await;
    host.fail("commit", "held", 1);
    let holding = async {
        while !host.path("config.json.holding").exists() {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    };
    tokio::select! {
        reply = h.call(&ada, CREATE, key(A)) => panic!("{}", reply.text()),
        () = holding => {}
    }
    fs::write(host.path("config.json.release"), "").unwrap();
    let locks = host.root().join(".account-locks");
    let finished = async {
        while fs::read_dir(&locks).unwrap().count() > 0 {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    };
    tokio::time::timeout(Duration::from_secs(10), finished)
        .await
        .expect("the lock is released");
    assert_eq!(
        h.result(&ada, LIST, json!(null))
            .await
            .as_array()
            .unwrap()
            .len(),
        1
    );
    assert_eq!(host.calls("commit"), 1);
    h.finish().await;
}
