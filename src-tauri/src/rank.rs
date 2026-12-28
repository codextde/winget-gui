//! winget returns matches in its own order, with "Firefox (ach)" to "Firefox (zu)" before other programs.
//! The program somebody typed the name of belongs on top.

use crate::model::SearchHit;

pub fn rank(hits: &mut [SearchHit], query: &str) {
    let query = query.trim().to_lowercase();
    hits.sort_by_cached_key(|hit| score(hit, &query));
}

fn score(hit: &SearchHit, query: &str) -> (u8, u8) {
    let name = hit.name.to_lowercase();
    let id = hit.id.to_lowercase();
    let mut parts = id.split('.');
    let publisher = parts.next().unwrap_or_default();
    let product = id.split_once('.').map_or(id.as_str(), |(_, product)| product);

    let quality = if name == query || id == query || product == query {
        0
    } else if words(&name).next().is_some_and(|word| word == query) || name.starts_with(&format!("{query} ")) {
        1
    } else if words(&name).any(|word| word == query) || parts.any(|part| part == query) {
        2
    } else if name.starts_with(query) || product.starts_with(query) {
        3
    } else if publisher == query {
        4
    } else if name.contains(query) || id.contains(query) {
        5
    } else {
        6
    };
    (quality, variant(&name, &id))
}

/// Previews and translations go behind the main edition.
fn variant(name: &str, id: &str) -> u8 {
    const PREVIEWS: [&str; 9] = ["beta", "alpha", "dev", "nightly", "canary", "preview", "insiders", "insider", "eap"];
    let preview = words(name).chain(id.split(['.', '-'])).any(|word| PREVIEWS.contains(&word));
    // "Mozilla.Firefox.de": a language code after the product.
    let mut parts = id.split('.').skip(2);
    let translation = parts
        .next()
        .is_some_and(|part| matches!(part.split('-').next().map(str::len), Some(2 | 3)) && name.ends_with(&format!("({part})")));
    u8::from(translation) * 2 + u8::from(preview)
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
        rank(&mut hits, query);
        hits.into_iter().map(|hit| hit.id).collect()
    }

    #[test]
    fn the_main_edition_comes_before_translations_and_previews() {
        let found = order(
            "Firefox",
            &[
                ("Mozilla.Firefox.ach", "Mozilla Firefox (ach)"),
                ("Mozilla.Firefox.DeveloperEdition", "Firefox Developer Edition"),
                ("Mozilla.Firefox.Beta", "Mozilla Firefox Beta (en-US)"),
                ("Mozilla.Firefox", "Mozilla Firefox (en-US)"),
            ],
        );
        assert_eq!(found[0], "Mozilla.Firefox");
        assert_eq!(found[3], "Mozilla.Firefox.ach");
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
