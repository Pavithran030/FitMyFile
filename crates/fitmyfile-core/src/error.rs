use serde::{Deserialize, Serialize};
use thiserror::Error;

/// Machine-readable error codes defined by the FitMyFile core specification.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ErrorCode {
    UnsupportedType,
    CorruptFile,
    TooLarge,
    TargetUnreachable,
    WriteFailed,
}

impl ErrorCode {
    pub fn as_str(&self) -> &'static str {
        match self {
            ErrorCode::UnsupportedType => "UNSUPPORTED_TYPE",
            ErrorCode::CorruptFile => "CORRUPT_FILE",
            ErrorCode::TooLarge => "TOO_LARGE",
            ErrorCode::TargetUnreachable => "TARGET_UNREACHABLE",
            ErrorCode::WriteFailed => "WRITE_FAILED",
        }
    }
}

/// Structured user-facing error with plain message and actionable recovery hint.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Error)]
#[serde(rename_all = "camelCase")]
#[error("{message}")]
pub struct FitError {
    pub code: ErrorCode,
    pub message: String,
    pub suggested_fix: String,
}

impl FitError {
    pub fn unsupported_type(message: impl Into<String>, suggested_fix: impl Into<String>) -> Self {
        Self {
            code: ErrorCode::UnsupportedType,
            message: message.into(),
            suggested_fix: suggested_fix.into(),
        }
    }

    pub fn corrupt_file(message: impl Into<String>, suggested_fix: impl Into<String>) -> Self {
        Self {
            code: ErrorCode::CorruptFile,
            message: message.into(),
            suggested_fix: suggested_fix.into(),
        }
    }

    pub fn too_large(message: impl Into<String>, suggested_fix: impl Into<String>) -> Self {
        Self {
            code: ErrorCode::TooLarge,
            message: message.into(),
            suggested_fix: suggested_fix.into(),
        }
    }

    pub fn target_unreachable(
        message: impl Into<String>,
        suggested_fix: impl Into<String>,
    ) -> Self {
        Self {
            code: ErrorCode::TargetUnreachable,
            message: message.into(),
            suggested_fix: suggested_fix.into(),
        }
    }

    pub fn write_failed(message: impl Into<String>, suggested_fix: impl Into<String>) -> Self {
        Self {
            code: ErrorCode::WriteFailed,
            message: message.into(),
            suggested_fix: suggested_fix.into(),
        }
    }
}
