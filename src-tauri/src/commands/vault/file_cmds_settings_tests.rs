use super::*;

#[test]
fn app_settings_rule_matches_the_shared_contract() {
    let contract: serde_json::Value = serde_json::from_str(include_str!(
        "../../../../src/shared/appSettingsFileContract.json"
    ))
    .unwrap();
    let vault_path = Path::new("/vault");
    for fixture in contract["fixtures"].as_array().unwrap() {
        let path = fixture["path"].as_str().unwrap();
        let entry = VaultEntry {
            path: vault_path.join(path).to_string_lossy().into_owned(),
            ..VaultEntry::default()
        };
        assert_eq!(
            is_app_settings_file(vault_path, &entry),
            fixture["appSettings"].as_bool().unwrap(),
            "{path}"
        );
    }
}
