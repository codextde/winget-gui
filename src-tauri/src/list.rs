//! App lists in the format of `winget export`, so both tools read each other's files.

use serde::{Deserialize, Serialize};

pub const SCHEMA: &str = "https://aka.ms/winget-packages.schema.2.0.json";

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "PascalCase")]
pub struct AppList {
    #[serde(rename = "$schema", default)]
    pub schema: String,
    pub sources: Vec<Source>,
    /// winget refuses a file with an empty version, but not one without.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub win_get_version: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "PascalCase")]
pub struct Source {
    pub packages: Vec<Package>,
    pub source_details: SourceDetails,
}

#[derive(Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "PascalCase")]
pub struct Package {
    #[serde(alias = "Id")]
    pub package_identifier: String,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "PascalCase", default)]
pub struct SourceDetails {
    pub argument: String,
    pub identifier: String,
    pub name: String,
    pub r#type: String,
}

impl AppList {
    /// Every package once, with the name of its source.
    pub fn ids(&self) -> Vec<(String, String)> {
        let mut ids: Vec<(String, String)> = Vec::new();
        for source in &self.sources {
            for package in &source.packages {
                let id = &package.package_identifier;
                if !ids.iter().any(|(known, _)| known.eq_ignore_ascii_case(id)) {
                    ids.push((id.clone(), source.source_details.name.clone()));
                }
            }
        }
        ids
    }
}

pub fn read(text: &str) -> Result<AppList, serde_json::Error> {
    // Editors on Windows like to put a byte order mark in front.
    serde_json::from_str(text.trim_start_matches('\u{feff}'))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_a_file_of_winget_export() {
        let text = "\u{feff}".to_owned()
            + r#"{ "$schema" : "https://aka.ms/winget-packages.schema.2.0.json", "CreationDate" : "2026-12-28T22:10:00.000-00:00",
              "Sources" : [ { "Packages" : [ { "PackageIdentifier" : "7zip.7zip" }, { "PackageIdentifier" : "Google.Chrome", "Version" : "159.0" } ],
              "SourceDetails" : { "Argument" : "https://cdn.winget.microsoft.com/cache", "Identifier" : "Microsoft.Winget.Source_8wekyb3d8bbwe", "Name" : "winget", "Type" : "Microsoft.PreIndexed.Package" } } ],
              "WinGetVersion" : "1.30.320" }"#;
        let list = read(&text).unwrap();
        assert_eq!(list.ids(), [("7zip.7zip".into(), "winget".into()), ("Google.Chrome".into(), "winget".into())]);
    }

    #[test]
    fn writes_the_keys_winget_expects() {
        let list = AppList {
            schema: SCHEMA.into(),
            sources: vec![Source {
                packages: vec![Package {
                    package_identifier: "7zip.7zip".into(),
                }],
                source_details: SourceDetails {
                    name: "winget".into(),
                    ..Default::default()
                },
            }],
            win_get_version: None,
        };
        let json = serde_json::to_value(&list).unwrap();
        assert_eq!(json["$schema"], SCHEMA);
        assert_eq!(json["Sources"][0]["Packages"][0]["PackageIdentifier"], "7zip.7zip");
        assert_eq!(json["Sources"][0]["SourceDetails"]["Type"], "");
        assert!(json.get("WinGetVersion").is_none() && json.get("CreationDate").is_none());
    }

    #[test]
    fn other_files_are_refused() {
        assert!(read("{}").is_err());
        assert!(read("not json").is_err());
    }
}
