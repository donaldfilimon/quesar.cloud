//! A private WDBX host for one test: a store root, a synthetic configuration
//! and the stand-in binary. Shared with quesar-server's tests.
#![allow(dead_code)]

use std::fs;
use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
use std::path::PathBuf;

use serde_json::json;

pub struct Host {
    pub dir: tempfile::TempDir,
    binary: PathBuf,
}

impl Host {
    /// `example` is the calling crate's build of `examples/fake_wdbx.rs`.
    pub fn new(example: &str) -> Self {
        // Cargo has moved test programs deeper into the profile directory over
        // time, so look upwards for `examples/` instead of counting levels.
        let test = std::env::current_exe().unwrap();
        let binary = test
            .ancestors()
            .map(|folder| folder.join("examples").join(example))
            .find(|path| path.is_file())
            .unwrap_or_else(|| {
                panic!("{example} is missing: run `cargo build --workspace --examples` first")
            });
        let host = Self {
            dir: tempfile::tempdir().unwrap(),
            binary,
        };
        fs::create_dir(host.root()).unwrap();
        fs::set_permissions(host.root(), fs::Permissions::from_mode(0o700)).unwrap();
        fs::create_dir(host.path("config.json.faults")).unwrap();
        host.configure(json!({
            "schema": "wdbx-typed-host-config-v1",
            "namespace": vec![1_u8; 32],
            "current": {
                "policy": vec![3_u8; 32], "consent": vec![4_u8; 32],
                "valid_from": 0, "valid_until": 4_000_000_000_000_i64,
                "grants": [{ "principal": vec![5_u8; 32], "role": "service", "writer": vec![6_u8; 16] }],
            },
            "history": [],
        }));
        fs::write(host.path("host.bin"), [7_u8; 32]).unwrap();
        host
    }

    pub fn path(&self, name: &str) -> PathBuf {
        self.dir.path().join(name)
    }

    pub fn root(&self) -> PathBuf {
        self.path("invoices $(x)")
    }

    pub fn configure(&self, config: serde_json::Value) {
        let mut options = fs::OpenOptions::new();
        let file = options.write(true).create(true).truncate(true).mode(0o600);
        let file = file.open(self.path("config.json")).unwrap();
        serde_json::to_writer(file, &config).unwrap();
    }

    /// The four settings.
    pub fn variables(&self) -> Vec<(&'static str, String)> {
        let text = |path: PathBuf| path.to_str().unwrap().to_owned();
        vec![
            ("WDBX_BINARY", text(self.binary.clone())),
            ("WDBX_COMMERCE_DIRECTORY", text(self.root())),
            ("WDBX_COMMERCE_CONFIG", text(self.path("config.json"))),
            ("WDBX_COMMERCE_HOST_KEY", text(self.path("host.bin"))),
        ]
    }

    /// The next `times` runs of `command` fail as `fault`.
    pub fn fail(&self, command: &str, fault: &str, times: usize) {
        for n in 0..times {
            let name = format!("{n}-{command}-{fault}");
            fs::write(self.path("config.json.faults").join(name), "").unwrap();
        }
    }

    /// How often `command` has run.
    pub fn calls(&self, command: &str) -> usize {
        let calls = fs::read_to_string(self.path("config.json.calls")).unwrap_or_default();
        calls.lines().filter(|line| *line == command).count()
    }

    /// Everything in the root that is not an invoice.
    pub fn leftovers(&self) -> Vec<String> {
        let mut names: Vec<String> = fs::read_dir(self.root())
            .unwrap()
            .map(|entry| entry.unwrap().file_name().into_string().unwrap())
            .filter(|name| name.starts_with('.'))
            .collect();
        names.sort();
        names
    }

    pub fn invoices(&self) -> usize {
        fs::read_dir(self.root()).unwrap().count() - self.leftovers().len()
    }

    /// Everything the invoice's ledger holds.
    pub fn journal(&self, id: &str) -> Vec<String> {
        let mut paths: Vec<PathBuf> = fs::read_dir(self.root().join(id).join("journals"))
            .unwrap()
            .map(|entry| entry.unwrap().path())
            .collect();
        paths.sort();
        paths
            .iter()
            .map(|path| fs::read_to_string(path).unwrap())
            .collect()
    }
}
