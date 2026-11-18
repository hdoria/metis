use serde_yaml::Value;

use super::persistence::write_optional_key;
use super::FilterGroup;

pub(super) fn edit_filters(current: &mut Value, update: Value) -> Result<(), String> {
    let observed = known_filters(current.clone())?;
    let update = known_filters(update)?;
    edit_filter_node(current, &observed, update)
}

fn known_filters(value: Value) -> Result<Value, String> {
    serde_yaml::from_value::<FilterGroup>(value)
        .and_then(serde_yaml::to_value)
        .map_err(|_| "invalid_view".into())
}

fn group_mode(node: &Value) -> Option<&'static str> {
    ["all", "any"]
        .into_iter()
        .find(|mode| node.get(mode).is_some())
}

fn edit_filter_node(raw: &mut Value, old: &Value, updated: Value) -> Result<(), String> {
    if *old == updated {
        return Ok(());
    }
    let map = raw.as_mapping_mut().ok_or("invalid_view")?;
    match (group_mode(old), group_mode(&updated)) {
        (Some(old_mode), Some(new_mode)) => {
            let raw_nodes = map.remove(old_mode).ok_or("invalid_view")?;
            let children = edit_filter_children(
                raw_nodes.as_sequence().ok_or("invalid_view")?,
                old[old_mode].as_sequence().ok_or("invalid_view")?,
                updated[new_mode].as_sequence().ok_or("invalid_view")?,
            )?;
            map.insert(new_mode.into(), Value::Sequence(children));
        }
        (None, None) => {
            for field in ["field", "op", "value", "regex"] {
                if old.get(field) != updated.get(field) {
                    write_optional_key(map, field.into(), updated.get(field).cloned());
                }
            }
        }
        _ => return Err("ambiguous_filters".into()),
    }
    Ok(())
}

fn edit_filter_children(
    raw: &[Value],
    old: &[Value],
    updated: &[Value],
) -> Result<Vec<Value>, String> {
    let mut origins = exact_filter_matches(raw, old, updated)?;
    reject_overlapping_filter_edits(raw, old, updated, &origins)?;
    match_unique_filters(&mut origins, old, updated, |left, right| {
        left.get("field")
            .is_some_and(|field| right.get("field") == Some(field))
    });
    match_unique_filters(&mut origins, old, updated, same_filter_kind);
    for (index, before) in old.iter().enumerate() {
        if origins.contains(&Some(index)) || !has_filter_extensions(&raw[index], before) {
            continue;
        }
        if updated
            .iter()
            .zip(&origins)
            .any(|(after, origin)| origin.is_none() && same_filter_kind(before, after))
        {
            return Err("ambiguous_filters".into());
        }
    }
    origins
        .into_iter()
        .zip(updated)
        .map(|(origin, after)| {
            let Some(index) = origin else {
                return Ok(after.clone());
            };
            let mut node = raw[index].clone();
            edit_filter_node(&mut node, &old[index], after.clone())?;
            Ok(node)
        })
        .collect()
}

fn exact_filter_matches(
    raw: &[Value],
    old: &[Value],
    updated: &[Value],
) -> Result<Vec<Option<usize>>, String> {
    let mut origins = Vec::with_capacity(updated.len());
    for after in updated {
        let equal: Vec<_> = old
            .iter()
            .enumerate()
            .filter_map(|(index, before)| (before == after).then_some(index))
            .collect();
        if let Some(&first) = equal.first() {
            let distinct = equal.iter().any(|&index| raw[index] != raw[first]);
            if distinct && equal.len() != updated.iter().filter(|node| *node == after).count() {
                return Err("ambiguous_filters".into());
            }
        }
        let origin = equal
            .into_iter()
            .find(|index| !origins.contains(&Some(*index)));
        origins.push(origin);
    }
    Ok(origins)
}

fn reject_overlapping_filter_edits(
    raw: &[Value],
    old: &[Value],
    updated: &[Value],
    origins: &[Option<usize>],
) -> Result<(), String> {
    let moved = origins
        .iter()
        .enumerate()
        .filter_map(|(slot, origin)| origin.filter(|index| *index != slot));
    for index in moved {
        let competing_update = updated
            .iter()
            .zip(origins)
            .any(|(after, origin)| origin.is_none() && same_filter_kind(after, &old[index]));
        if competing_update && has_competing_metadata(index, raw, old, origins) {
            return Err("ambiguous_filters".into());
        }
    }
    Ok(())
}

fn has_competing_metadata(
    index: usize,
    raw: &[Value],
    old: &[Value],
    origins: &[Option<usize>],
) -> bool {
    let anchor = &old[index];
    let anchor_has_extensions = has_filter_extensions(&raw[index], anchor);
    old.iter()
        .enumerate()
        .filter(|(index, before)| {
            !origins.contains(&Some(*index)) && same_filter_kind(before, anchor)
        })
        .any(|(index, before)| anchor_has_extensions || has_filter_extensions(&raw[index], before))
}

fn match_unique_filters(
    origins: &mut [Option<usize>],
    old: &[Value],
    updated: &[Value],
    same: impl Fn(&Value, &Value) -> bool,
) {
    // Match only reciprocal single candidates. Guessing an index can move
    // metadata from a removed condition to the condition that follows it.
    for (updated_index, after) in updated.iter().enumerate() {
        if origins[updated_index].is_some() {
            continue;
        }
        let mut candidates = old
            .iter()
            .enumerate()
            .filter(|(index, before)| !origins.contains(&Some(*index)) && same(before, after));
        let Some((old_index, before)) = candidates.next() else {
            continue;
        };
        if candidates.next().is_some() {
            continue;
        }
        let matches = updated
            .iter()
            .zip(origins.iter())
            .filter(|(node, origin)| origin.is_none() && same(before, node));
        if matches.count() == 1 {
            origins[updated_index] = Some(old_index);
        }
    }
}

fn same_filter_kind(left: &Value, right: &Value) -> bool {
    group_mode(left).is_some() == group_mode(right).is_some()
}

fn has_filter_extensions(raw: &Value, known: &Value) -> bool {
    let Some(raw) = raw.as_mapping() else {
        return true;
    };
    if let Some(mode) = group_mode(known) {
        let raw_children = raw[mode].as_sequence().into_iter().flatten();
        let known_children = known[mode].as_sequence().into_iter().flatten();
        raw.len() != 1
            || raw_children
                .zip(known_children)
                .any(|(raw, known)| has_filter_extensions(raw, known))
    } else {
        raw.keys()
            .any(|key| !matches!(key.as_str(), Some("field" | "op" | "value" | "regex")))
    }
}
