use crate::architecture::rules::limits::{limit_from_document, parse_limits, LimitsError};

const VALID_LIMITS_TABLE: &str = r#"
| Key | Value | Unit |
| --- | --- | --- |
| `loc.source.warning` | 400 | physical lines |
| `ifs.max-depth` | 2 | levels |
"#;

#[test]
fn test_should_parse_limits_when_table_is_valid() {
    // Arrange
    let markdown = VALID_LIMITS_TABLE;

    // Act
    let values = parse_limits(markdown).expect("valid table must parse");

    // Assert
    assert_eq!(values.get("loc.source.warning"), Some(&400));
    assert_eq!(values.get("ifs.max-depth"), Some(&2));
    assert_eq!(values.len(), 2);
}

#[test]
fn test_should_report_missing_key_when_limit_is_absent() {
    // Arrange
    let markdown = VALID_LIMITS_TABLE;

    // Act
    let result = limit_from_document(markdown, "missing.key");

    // Assert
    assert_eq!(
        result,
        Err(LimitsError::MissingKey("missing.key".to_string()))
    );
}

#[test]
fn test_should_report_non_numeric_value_when_value_is_not_a_number() {
    // Arrange
    let markdown = "| Key | Value |\n| --- | --- |\n| `ifs.max-depth` | two |\n";

    // Act
    let result = parse_limits(markdown);

    // Assert
    assert_eq!(
        result,
        Err(LimitsError::NonNumericValue {
            key: "ifs.max-depth".to_string(),
            value: "two".to_string(),
        })
    );
}

#[test]
fn test_should_report_non_numeric_value_when_value_is_a_decimal() {
    // Arrange
    let markdown = "| Key | Value |\n| --- | --- |\n| `ifs.max-depth` | 2.5 |\n";

    // Act
    let result = parse_limits(markdown);

    // Assert
    assert_eq!(
        result,
        Err(LimitsError::NonNumericValue {
            key: "ifs.max-depth".to_string(),
            value: "2.5".to_string(),
        })
    );
}

#[test]
fn test_should_ignore_table_when_header_is_not_key_and_value() {
    // Arrange
    let markdown = "| Key | Value |\n| --- | --- |\n| `ifs.max-depth` | 2 |\n\n| Name | Score |\n| --- | --- |\n| `ifs.max-depth` | not-a-number |\n";

    // Act
    let values = parse_limits(markdown).expect("valid limits table must parse");

    // Assert
    assert_eq!(values.get("ifs.max-depth"), Some(&2));
    assert_eq!(values.len(), 1);
}

#[test]
fn test_should_ignore_limits_table_when_it_is_inside_a_fenced_code_block() {
    // Arrange
    let markdown = "```\n| Key | Value |\n| --- | --- |\n| `ifs.max-depth` | 2.5 |\n```\n\n| Key | Value |\n| --- | --- |\n| `ifs.max-depth` | 2 |\n";

    // Act
    let values = parse_limits(markdown).expect("valid limits table must parse");

    // Assert
    assert_eq!(values.get("ifs.max-depth"), Some(&2));
    assert_eq!(values.len(), 1);
}

#[test]
fn test_should_report_duplicate_key_when_key_is_repeated() {
    // Arrange
    let markdown =
        "| Key | Value |\n| --- | --- |\n| `ifs.max-depth` | 2 |\n| `ifs.max-depth` | 2 |\n";

    // Act
    let result = parse_limits(markdown);

    // Assert
    assert_eq!(
        result,
        Err(LimitsError::DuplicateKey("ifs.max-depth".to_string()))
    );
}
