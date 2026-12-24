//! Invoices over a stand-in `wdbx` (`examples/fake_wdbx.rs`): the cases of
//! `commerce.server.test.ts` and the failures the adapter must survive. The
//! real binary is never run here.

#[path = "support/wdbx.rs"]
mod wdbx;

use std::fs;
use std::os::unix::fs::{MetadataExt, PermissionsExt, symlink};
use std::sync::Arc;
use std::time::Duration;

use quesar_auth::FixedClock;
use quesar_contract::commerce::CommerceOrderStatus;
use quesar_services::commerce::{CommerceError, CommerceRepository, WdbxOptions, WdbxStore};
use quesar_services::crypto::SealingKeys;
use serde_json::json;
use time::macros::datetime;
use wdbx::Host;

const KEY: &str = "BAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQ=";
const OTHER_KEY: &str = "BQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQU=";
const A: &str = "6f1c3c1e-0f5e-4c57-9d0a-3f1a51a0b001";
const B: &str = "6f1c3c1e-0f5e-4c57-9d0a-3f1a51a0b002";

fn host() -> Host {
    Host::new("fake_wdbx")
}

fn store(host: &Host) -> WdbxStore {
    let variables = host.variables();
    let lookup = |name: &str| {
        let found = variables.iter().find(|(key, _)| *key == name)?;
        Some(found.1.as_str())
    };
    WdbxStore::new(WdbxOptions::from_lookup(lookup).unwrap())
}

fn repository(
    store: WdbxStore,
    current: Option<&str>,
    previous: Option<&str>,
) -> CommerceRepository {
    let clock = FixedClock::new(datetime!(2026-12-24 12:00 UTC));
    CommerceRepository::new(store, SealingKeys::new(current, previous), Arc::new(clock))
}

fn invoices(host: &Host) -> Arc<CommerceRepository> {
    Arc::new(repository(store(host), Some(KEY), None))
}

#[test]
fn every_path_must_be_absolute() {
    let host = host();
    for (missing, _) in host.variables() {
        for bad in [None, Some(""), Some("relative/path"), Some(" /spaced")] {
            let variables = host.variables();
            let found = WdbxOptions::from_lookup(|name| {
                if name == missing {
                    return bad;
                }
                let (_, value) = variables.iter().find(|(key, _)| *key == name)?;
                Some(value)
            });
            assert!(found.is_none(), "{missing} {bad:?}");
        }
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn competing_creates_make_one_invoice_with_fixed_money() {
    let host = host();
    let repo = invoices(&host);
    let tasks: Vec<_> = (0..4)
        .map(|_| {
            let repo = repo.clone();
            tokio::spawn(async move { repo.create("buyer-1", A).await.unwrap() })
        })
        .collect();
    let mut ids = Vec::new();
    for task in tasks {
        let order = task.await.unwrap();
        assert_eq!(order.amount_minor, 250_000);
        assert_eq!(order.status, CommerceOrderStatus::AwaitingPayment);
        assert_eq!(order.created_at, "2026-12-24T12:00:00.000Z");
        assert_eq!(
            order.invoice_number,
            format!("QSR-{}", order.id.to_uppercase())
        );
        ids.push(order.id);
    }
    ids.dedup();
    assert_eq!(ids.len(), 1);
    assert_eq!(host.invoices(), 1);

    // The key belongs to its buyer, exactly as it is spelled.
    assert_ne!(repo.create("buyer-2", A).await.unwrap().id, ids[0]);
    assert_ne!(
        repo.create("buyer-1", &A.to_uppercase()).await.unwrap().id,
        ids[0]
    );
    assert_eq!(repo.list("nobody").await.unwrap(), []);
    // Another process sees the same.
    assert_eq!(invoices(&host).list("buyer-1").await.unwrap().len(), 2);

    let journal = host.journal(&ids[0]);
    assert_eq!(journal.len(), 1);
    assert!(journal[0].contains("v1."));
    assert!(!journal[0].contains("buyer-1") && !journal[0].contains("Pilot"));
    let mode = fs::metadata(host.root().join(&ids[0])).unwrap().mode();
    assert_eq!(mode & 0o777, 0o700);
    assert_eq!(host.leftovers(), [".account-ledgers", ".account-locks"]);
    assert_eq!(
        fs::read_dir(host.root().join(".account-locks"))
            .unwrap()
            .count(),
        0
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn an_invoice_ends_once() {
    let host = host();
    let repo = invoices(&host);
    let id = repo.create("buyer", A).await.unwrap().id;
    let unavailable = Err(CommerceError::InvoiceUnavailable);
    assert_eq!(repo.cancel("stranger", &id).await, unavailable);
    assert_eq!(
        repo.settle("admin", &id, "\n").await,
        Err(CommerceError::InvalidReference)
    );

    let (one, two) = tokio::join!(
        repo.settle("admin", &id, "wire-1"),
        repo.settle("admin", &id, "wire-2")
    );
    assert!(one.is_ok() != two.is_ok());
    let paid = one.or(two).unwrap();
    assert_eq!(paid.paid_at.as_deref(), Some("2026-12-24T12:00:00.000Z"));
    assert_eq!(repo.cancel("buyer", &id).await, unavailable);
    assert_eq!(repo.settle("other-admin", &id, "wire-1").await, unavailable);
    assert_eq!(repo.list("buyer").await.unwrap(), [paid]);

    let second = repo.create("buyer", B).await.unwrap().id;
    let cancelled = repo.cancel("buyer", &second).await.unwrap();
    assert_eq!(cancelled.status, CommerceOrderStatus::Cancelled);
    assert_eq!(repo.cancel("buyer", &second).await.unwrap(), cancelled);
    assert_eq!(repo.settle("admin", &second, "wire-1").await, unavailable);
}

#[tokio::test]
async fn a_deleted_account_leaves_its_invoices_and_can_make_no_more() {
    let host = host();
    let repo = invoices(&host);
    let id = repo.create("buyer", A).await.unwrap().id;
    let settled = repo.settle("admin", &id, "wire-1").await.unwrap();
    assert_eq!(repo.unlink("buyer").await, Ok(1));
    assert_eq!(repo.list("buyer").await.unwrap(), []);
    assert_eq!(repo.unlink("buyer").await, Ok(0));
    assert_eq!(
        repo.create("buyer", B).await,
        Err(CommerceError::AccountUnavailable)
    );
    assert_eq!(host.invoices(), 1);

    // The settler goes too: four events, the most an invoice can have.
    assert_eq!(repo.unlink("admin").await, Ok(1));
    assert_eq!(
        repo.settle("admin", &id, "wire-1").await,
        Err(CommerceError::AccountUnavailable)
    );
    let journal = host.journal(&id);
    let last: serde_json::Value = serde_json::from_str(journal.last().unwrap()).unwrap();
    let text = SealingKeys::new(Some(KEY), None)
        .open(last["value"].as_str().unwrap(), &format!("commerce:{id}"))
        .unwrap();
    assert!(
        !text.contains("\"buyer\"") && !text.contains("\"admin\""),
        "{text}"
    );
    let state: serde_json::Value = serde_json::from_str(&text).unwrap();
    assert_eq!(state["settledBy"], "deleted-account");
    assert_eq!(state["paymentReference"], "wire-1");
    assert_eq!(state["order"], serde_json::to_value(settled).unwrap());
}

#[tokio::test(flavor = "multi_thread")]
async fn a_create_racing_a_deletion_is_never_left_attributed() {
    let host = host();
    let repo = invoices(&host);
    repo.create("buyer", A).await.unwrap();
    let (_, unlinked) = tokio::join!(repo.create("buyer", B), repo.unlink("buyer"));
    unlinked.unwrap();
    assert_eq!(repo.list("buyer").await.unwrap(), []);
}

#[tokio::test]
async fn an_unconfirmed_commit_is_looked_up_not_repeated() {
    let host = host();
    let repo = invoices(&host);
    host.fail("commit", "unacknowledged", 1);
    let id = repo.create("buyer", A).await.unwrap().id;
    assert_eq!(host.journal(&id).len(), 1);
    assert_eq!(host.calls("commit"), 1);

    // A failure that wrote nothing is tried again, a bounded number of times.
    host.fail("commit", "refused", 3);
    repo.cancel("buyer", &id).await.unwrap();
    assert_eq!(host.journal(&id).len(), 2);
    host.fail("commit", "busy", 8);
    assert_eq!(
        repo.create("buyer", B).await,
        Err(CommerceError::Unconfirmed)
    );
    assert_eq!(host.leftovers(), [".account-ledgers", ".account-locks"]);
    assert_eq!(
        repo.create("buyer", B).await.unwrap().status,
        CommerceOrderStatus::AwaitingPayment
    );
    assert_eq!(host.invoices(), 2);
}

#[tokio::test]
async fn a_commit_decided_on_an_old_value_is_not_applied() {
    let host = host();
    let repo = invoices(&host);
    let id = repo.create("buyer", A).await.unwrap().id;
    host.fail("commit", "overtaken", 1);
    // The other writer's value is not an invoice, which stops the retry.
    assert!(matches!(
        repo.cancel("buyer", &id).await,
        Err(CommerceError::Operator(_))
    ));
    assert_eq!(host.journal(&id).len(), 2);
}

#[tokio::test]
async fn a_failed_inspection_writes_nothing() {
    let host = host();
    let repo = invoices(&host);
    let id = repo.create("buyer", A).await.unwrap().id;
    let commits = host.calls("commit");
    for fault in ["refused", "garbage", "flood"] {
        host.fail("inspect", fault, 1);
        assert_eq!(
            repo.cancel("buyer", &id).await,
            Err(CommerceError::LedgerUnavailable),
            "{fault}"
        );
    }
    for fault in ["foreign", "conflict"] {
        host.fail("inspect", fault, 1);
        let refused = repo.cancel("buyer", &id).await;
        assert!(
            matches!(refused, Err(CommerceError::Operator(_))),
            "{fault}"
        );
    }
    assert_eq!(host.calls("commit"), commits);
    // Contention alone is waited out.
    host.fail("inspect", "busy", 2);
    assert!(repo.cancel("buyer", &id).await.is_ok());
}

#[tokio::test]
async fn a_command_that_hangs_is_killed() {
    let host = host();
    let mut slow = store(&host);
    slow.timeout = Duration::from_millis(200);
    host.fail("inspect", "held", 1);
    let refused = repository(slow, Some(KEY), None).list("buyer").await;
    // No invoice yet, so nothing ran.
    assert_eq!(refused, Ok(Vec::new()));
    let repo = invoices(&host);
    let mut slow = store(&host);
    slow.timeout = Duration::from_millis(200);
    fs::remove_file(host.path("config.json.faults/0-inspect-held")).unwrap();
    let id = repo.create("buyer", A).await.unwrap().id;
    host.fail("inspect", "held", 1);
    let refused = repository(slow, Some(KEY), None).cancel("buyer", &id).await;
    assert_eq!(refused, Err(CommerceError::LedgerUnavailable));
}

#[tokio::test]
async fn a_held_lock_is_reported_and_left_alone() {
    let host = host();
    let repo = invoices(&host);
    let lock = host.root().join(".creation-lock");
    fs::create_dir(&lock).unwrap();
    assert_eq!(repo.create("buyer", A).await, Err(CommerceError::Busy));
    assert!(lock.is_dir());
    assert_eq!(host.invoices(), 0);
}

#[tokio::test]
async fn an_unsafe_store_is_refused() {
    let host = host();
    let repo = invoices(&host);
    // A name no ledger has never reaches the file system.
    for id in ["../x", "", &A.to_uppercase()] {
        let refused = repo.cancel("buyer", id).await;
        assert_eq!(refused, Err(CommerceError::InvoiceUnavailable), "{id}");
    }
    assert_eq!(
        repo.cancel("buyer", A).await,
        Err(CommerceError::InvoiceUnavailable)
    );
    assert_eq!(host.invoices(), 0);

    let link = host.root().join(A);
    symlink(host.dir.path(), &link).unwrap();
    assert!(matches!(
        repo.list("buyer").await,
        Err(CommerceError::Operator(_))
    ));
    assert!(matches!(
        repo.cancel("buyer", A).await,
        Err(CommerceError::Operator(_))
    ));
    fs::remove_file(link).unwrap();

    fs::set_permissions(host.root(), fs::Permissions::from_mode(0o750)).unwrap();
    assert!(matches!(
        repo.create("buyer", A).await,
        Err(CommerceError::Operator(_))
    ));
    assert_eq!(host.calls("inspect"), 0);
}

#[tokio::test]
async fn a_host_configuration_must_be_exact() {
    let host = host();
    let repo = invoices(&host);
    let good: serde_json::Value =
        serde_json::from_slice(&fs::read(host.path("config.json")).unwrap()).unwrap();
    let mut epoch = good["current"].clone();
    epoch["grants"][0]["writer"] = json!(vec![9_u8; 16]);
    for (pointer, value) in [
        ("/schema", json!("v2")),
        ("/namespace", json!(vec![1_u8; 31])),
        ("/namespace/0", json!(256)),
        ("/current/grants/0/role", json!("admin")),
        ("/current/grants", json!([])),
        ("/current/valid_from", json!(0.5)),
        ("/current/valid_until", json!(9_007_199_254_740_992_i64)),
        ("/history", json!([epoch])),
    ] {
        let mut bad = good.clone();
        *bad.pointer_mut(pointer).unwrap() = value;
        host.configure(bad);
        let refused = repo.create("buyer", A).await;
        assert!(
            matches!(refused, Err(CommerceError::Operator(_))),
            "{pointer}"
        );
    }
    let mut extra = good;
    extra["note"] = json!(1);
    host.configure(extra);
    assert!(repo.create("buyer", A).await.is_err());
    assert_eq!(host.calls("inspect"), 0);
}

#[tokio::test]
async fn the_1001st_invoice_is_refused_and_the_others_still_list() {
    let host = host();
    let repo = invoices(&host);
    for n in 0..1000 {
        let path = host.root().join(format!("00000000-0000-4000-a000-{n:012}"));
        fs::create_dir(&path).unwrap();
        fs::set_permissions(&path, fs::Permissions::from_mode(0o700)).unwrap();
    }
    assert_eq!(repo.create("buyer", A).await, Err(CommerceError::Capacity));
    assert_eq!(host.invoices(), 1000);
    fs::create_dir(host.root().join(A)).unwrap();
    assert!(matches!(
        repo.list("buyer").await,
        Err(CommerceError::Operator(_))
    ));
}

#[tokio::test]
async fn a_sealed_invoice_opens_only_in_its_place() {
    let host = host();
    let repo = invoices(&host);
    let first = repo.create("buyer", A).await.unwrap().id;
    let second = repo.create("buyer", B).await.unwrap().id;

    // A rotated key still reads it; no key and a wrong key do not, and no key
    // stores nothing.
    let rotated = repository(store(&host), Some(OTHER_KEY), Some(KEY));
    assert_eq!(rotated.list("buyer").await.unwrap().len(), 2);
    for key in [None, Some(OTHER_KEY)] {
        let refused = repository(store(&host), key, None).list("buyer").await;
        assert!(matches!(refused, Err(CommerceError::Operator(_))));
    }
    let unsealed = repository(store(&host), None, None)
        .create("other", A)
        .await;
    assert!(matches!(unsealed, Err(CommerceError::Operator(_))));

    let journal = |id: &str| host.root().join(id).join("journals/00000001.json");
    fs::copy(journal(&first), journal(&second)).unwrap();
    assert!(matches!(
        repo.list("buyer").await,
        Err(CommerceError::Operator(_))
    ));
}
