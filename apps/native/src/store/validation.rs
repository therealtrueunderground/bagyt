//! Validate the IPC envelope before touching disk. Never reserialize opaque extensions.
use super::Result;
use serde::de::{self, DeserializeSeed, MapAccess, SeqAccess, Visitor};
use serde::Deserialize;
use std::collections::HashSet;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct ToolProject {
    v: u8,
    id: String,
    title: String,
    #[serde(rename = "extensions")]
    _extensions: Extensions,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Project {
    v: u8,
    id: String,
    title: String,
    room: Room,
    items: Vec<Item>,
    #[serde(default, rename = "extensions")]
    _extensions: Extensions,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Room {
    width: u32,
    depth: u32,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Item {
    id: String,
    kind: String,
    label: String,
    x: u32,
    y: u32,
    width: u32,
    depth: u32,
}

fn identifier(s: &str) -> bool {
    (1..=96).contains(&s.len())
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

fn caption(s: &str) -> bool {
    !s.trim_matches(|c: char| c.is_whitespace() || c == '\u{feff}')
        .is_empty()
        && s.encode_utf16().count() <= 120
        && !s.chars().any(char::is_control)
}

// serde_json::Value silently drops duplicate members. Walk extensions without
// materializing the whole tree or losing the original decimal representation.
#[derive(Default)]
struct Extensions;

impl<'de> Deserialize<'de> for Extensions {
    fn deserialize<D: de::Deserializer<'de>>(d: D) -> std::result::Result<Self, D::Error> {
        d.deserialize_map(Check(2)).map(|_| Self)
    }
}

struct Check(u8);

impl<'de> DeserializeSeed<'de> for Check {
    type Value = ();

    fn deserialize<D: de::Deserializer<'de>>(self, d: D) -> std::result::Result<(), D::Error> {
        if self.0 > 24 {
            return Err(de::Error::custom("nesting"));
        }
        d.deserialize_any(self)
    }
}

impl<'de> Visitor<'de> for Check {
    type Value = ();

    fn expecting(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
        f.write_str("bounded inert project data")
    }

    fn visit_unit<E: de::Error>(self) -> std::result::Result<(), E> {
        Ok(())
    }
    fn visit_bool<E: de::Error>(self, _: bool) -> std::result::Result<(), E> {
        Ok(())
    }
    fn visit_str<E: de::Error>(self, _: &str) -> std::result::Result<(), E> {
        Ok(())
    }
    fn visit_u64<E: de::Error>(self, _: u64) -> std::result::Result<(), E> {
        Ok(())
    }
    fn visit_i64<E: de::Error>(self, _: i64) -> std::result::Result<(), E> {
        Ok(())
    }
    fn visit_f64<E: de::Error>(self, _: f64) -> std::result::Result<(), E> {
        Ok(())
    }

    fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> std::result::Result<(), A::Error> {
        while seq.next_element_seed(Check(self.0 + 1))?.is_some() {}
        Ok(())
    }

    fn visit_map<M: MapAccess<'de>>(self, mut map: M) -> std::result::Result<(), M::Error> {
        let mut seen = HashSet::new();
        while let Some(key) = map.next_key::<String>()? {
            if matches!(key.as_str(), "__proto__" | "prototype" | "constructor")
                || !seen.insert(key)
            {
                return Err(de::Error::custom("unsafe extension key"));
            }
            map.next_value_seed(Check(self.0 + 1))?;
        }
        Ok(())
    }
}

pub fn check(text: &str) -> Result<(u8, String)> {
    if text.len() > 1_048_576 {
        return Err("oversize");
    }
    // Deserialize strict shapes directly. A generic JSON Value would discard
    // duplicate members before the per-extension validation could inspect them.
    let p = match serde_json::from_str::<Project>(text) {
        Ok(plan) => plan,
        Err(_) => {
            let tool: ToolProject = serde_json::from_str(text).map_err(|_| "invalid")?;
            if tool.v != 2 || !identifier(&tool.id) || !caption(&tool.title) {
                return Err("invalid");
            }
            return Ok((tool.v, tool.title));
        }
    };
    if p.v != 1
        || !identifier(&p.id)
        || !caption(&p.title)
        || !(1..=100_000).contains(&p.room.width)
        || !(1..=100_000).contains(&p.room.depth)
        || p.items.len() > 256
    {
        return Err("invalid");
    }
    let mut ids = HashSet::new();
    for item in p.items {
        if !identifier(&item.id)
            || !ids.insert(item.id)
            || !caption(&item.label)
            || !matches!(item.kind.as_str(), "table" | "display" | "bench" | "plant")
            || item.width == 0
            || item.depth == 0
            || item.x.saturating_add(item.width) > p.room.width
            || item.y.saturating_add(item.depth) > p.room.depth
        {
            return Err("invalid");
        }
    }
    Ok((p.v, p.title))
}
