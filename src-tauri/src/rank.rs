//! winget returns matches in its own order, with "Firefox (ach)" to "Firefox (zu)" before other programs.
//! The program somebody typed the name of belongs on top, editions in other languages at the end.

use crate::model::SearchHit;

/// `locale` is the user's language, e.g. "de-DE".
pub fn rank(hits: &mut [SearchHit], query: &str, locale: &str) {
    let query = query.trim().to_lowercase();
    let locale = locale.to_lowercase();
    hits.sort_by_cached_key(|hit| score(hit, &query, &locale));
}

fn score(hit: &SearchHit, query: &str, locale: &str) -> (bool, u8, u8) {
    let name = hit.name.to_lowercase();
    let id = hit.id.to_lowercase();
    // "Mozilla.Firefox.de": Mozilla Firefox (de)
    let language = id
        .rsplit_once('.')
        .filter(|(_, last)| name.ends_with(&format!("({last})")) && is_language(last));
    let own = language.is_some_and(|(_, language)| language == locale || locale.split('-').next() == Some(language));
    let main = language.map_or(id.as_str(), |(main, _)| main);
    let product = main.split_once('.').map_or(main, |(_, product)| product);

    let quality = if name == query || id == query || product == query {
        0
    } else if words(&name).next() == Some(query) || name.starts_with(&format!("{query} ")) {
        1
    } else if words(&name).any(|word| word == query) || product.split('.').any(|part| part == query) {
        2
    } else if name.starts_with(query) || product.starts_with(query) {
        3
    } else if name.contains(query) || id.contains(query) {
        4
    } else {
        5
    };
    const PREVIEWS: [&str; 9] = ["beta", "alpha", "dev", "nightly", "canary", "preview", "insiders", "insider", "eap"];
    let preview = words(&name).chain(main.split(['.', '-'])).any(|word| PREVIEWS.contains(&word));
    (language.is_some() && !own, quality, u8::from(preview) * 2 + u8::from(own))
}

fn is_language(part: &str) -> bool {
    let mut parts = part.split('-');
    parts.next().is_some_and(|code| matches!(code.len(), 2 | 3)) && parts.all(|region| region.len() <= 4)
}

fn words(text: &str) -> impl Iterator<Item = &str> {
    text.split(|c: char| !c.is_alphanumeric()).filter(|word| !word.is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn order(query: &str, hits: &[(&str, &str)]) -> Vec<String> {
        let mut hits: Vec<_> = hits
            .iter()
            .map(|(id, name)| SearchHit {
                id: id.to_string(),
                name: name.to_string(),
                catalog: "winget".into(),
            })
            .collect();
        rank(&mut hits, query, "de-AT");
        hits.into_iter().map(|hit| hit.id).collect()
    }

    #[test]
    fn the_main_edition_comes_before_translations_and_previews() {
        let found = order(
            "Firefox",
            &[
                ("Mozilla.Firefox.ach", "Mozilla Firefox (ach)"),
                ("Mozilla.Firefox.DeveloperEdition.pt-BR", "Firefox Developer Edition (pt-BR)"),
                ("Mozilla.Firefox.DeveloperEdition", "Firefox Developer Edition (en-US)"),
                ("Mozilla.Firefox.Beta", "Mozilla Firefox Beta (en-US)"),
                ("Mozilla.Firefox.de", "Mozilla Firefox (de)"),
                ("Mozilla.Firefox.ESR", "Mozilla Firefox ESR (en-US)"),
                ("Mozilla.Firefox", "Mozilla Firefox (en-US)"),
            ],
        );
        assert_eq!(found[..2], ["Mozilla.Firefox", "Mozilla.Firefox.de"]);
        assert_eq!(found[2..5], ["Mozilla.Firefox.DeveloperEdition", "Mozilla.Firefox.ESR", "Mozilla.Firefox.Beta"]);
        assert!(found[5..].contains(&"Mozilla.Firefox.ach".to_string()));
    }

    #[test]
    fn an_exact_name_beats_a_name_that_only_contains_it() {
        let found = order(
            "zoom",
            &[
                ("X.ZoomIt", "ZoomIt"),
                ("Zoom.ZoomRooms", "Zoom Rooms"),
                ("Zoom.Zoom", "Zoom Workplace"),
                ("Y.AutoZoom", "AutoZoom"),
            ],
        );
        assert_eq!(found, ["Zoom.Zoom", "Zoom.ZoomRooms", "X.ZoomIt", "Y.AutoZoom"]);
    }

    #[test]
    fn equal_matches_keep_the_order_of_winget() {
        assert_eq!(order("tool", &[("B.B", "Tool B"), ("A.A", "Tool A")]), ["B.B", "A.A"]);
    }
}
