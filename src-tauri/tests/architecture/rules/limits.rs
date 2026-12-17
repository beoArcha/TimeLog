use std::collections::HashMap;

/// The single source of truth for every numeric project limit.
pub const LIMITS_DOCUMENT: &str = include_str!("../../../../docs/manifesto/LIMITS.md");
pub const MAX_NESTED_IFS_KEY: &str = "ifs.max-depth";

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum LimitsError {
    #[error("Limit '{0}' is missing from LIMITS.md")]
    MissingKey(String),
    #[error("Limit '{key}' has non-numeric value '{value}' in LIMITS.md")]
    NonNumericValue { key: String, value: String },
    #[error("Limit '{0}' is defined more than once in LIMITS.md")]
    DuplicateKey(String),
}

fn is_table_separator(cell: &str) -> bool {
    let trimmed = cell.trim_matches(':');
    trimmed.len() >= 3 && trimmed.chars().all(|character| character == '-')
}

fn split_row(line: &str) -> Option<Vec<&str>> {
    let trimmed = line.trim();
    let inner = trimmed.strip_prefix('|')?;
    let inner = inner.strip_suffix('|').unwrap_or(inner);
    Some(inner.split('|').map(str::trim).collect())
}

fn fence_marker(line: &str) -> Option<&'static str> {
    let trimmed_start = line.trim_start();
    if trimmed_start.starts_with("```") {
        Some("```")
    } else if trimmed_start.starts_with("~~~") {
        Some("~~~")
    } else {
        None
    }
}

fn is_whole_non_negative_integer(value: &str) -> bool {
    !value.is_empty() && value.bytes().all(|byte| byte.is_ascii_digit())
}

/// Parses every row of the `Key | Value` tables of the limits document into a numeric map.
pub fn parse_limits(markdown: &str) -> Result<HashMap<String, usize>, LimitsError> {
    let mut values = HashMap::new();
    let mut active_fence: Option<&str> = None;
    let mut in_limits_table = false;

    for line in markdown.lines() {
        if let Some(marker) = fence_marker(line) {
            if active_fence.is_none() || active_fence == Some(marker) {
                active_fence = if active_fence.is_none() {
                    Some(marker)
                } else {
                    None
                };
                in_limits_table = false;
                continue;
            }
        }
        if active_fence.is_some() {
            continue;
        }

        let Some(cells) = split_row(line) else {
            in_limits_table = false;
            continue;
        };
        if cells.len() < 2 {
            in_limits_table = false;
            continue;
        }

        let key_cell = cells[0];
        let value_cell = cells[1];
        if key_cell == "Key" {
            in_limits_table = value_cell == "Value";
            continue;
        }
        if is_table_separator(key_cell) || !in_limits_table {
            continue;
        }

        let key = key_cell.trim_matches('`').trim().to_string();
        if !is_whole_non_negative_integer(value_cell) {
            return Err(LimitsError::NonNumericValue {
                key,
                value: value_cell.to_string(),
            });
        }
        let value = value_cell
            .parse::<usize>()
            .map_err(|_| LimitsError::NonNumericValue {
                key: key.clone(),
                value: value_cell.to_string(),
            })?;
        if values.insert(key.clone(), value).is_some() {
            return Err(LimitsError::DuplicateKey(key));
        }
    }

    Ok(values)
}

/// Reads one numeric limit from a limits document and fails with a typed error when it is absent.
pub fn limit_from_document(markdown: &str, key: &str) -> Result<usize, LimitsError> {
    let values = parse_limits(markdown)?;
    values
        .get(key)
        .copied()
        .ok_or_else(|| LimitsError::MissingKey(key.to_string()))
}

/// Maximum allowable nested `if` statement depth read from `docs/manifesto/LIMITS.md`.
pub fn max_allowed_if_depth() -> Result<usize, LimitsError> {
    limit_from_document(LIMITS_DOCUMENT, MAX_NESTED_IFS_KEY)
}
