use std::fs;
use std::path::PathBuf;
use std::process::ExitCode;

use clap::{Parser, Subcommand, ValueEnum};
use fitmyfile_core::model::{InputType, Job, OutputFormat, Unit};
use fitmyfile_core::{export_job, inspect_file, list_profiles, preview_job};

#[derive(Parser)]
#[command(
    name = "fitmyfile-cli",
    version,
    about = "Offline photo and signature solver for FitMyFile"
)]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Clone, Copy, ValueEnum)]
enum CliInputType {
    Photo,
    Signature,
}

#[derive(Clone, Copy, ValueEnum)]
enum CliUnit {
    Px,
    Cm,
    Mm,
    Inch,
}

#[derive(Clone, Copy, ValueEnum)]
enum CliFormat {
    Jpg,
    Png,
}

#[derive(Subcommand)]
enum Commands {
    /// Inspect an image file using magic-byte content detection
    Inspect {
        /// Input image path
        input: PathBuf,
        /// Print machine-readable JSON output
        #[arg(long)]
        json: bool,
    },
    /// Solve dimensions and KB range, optionally exporting the verified result
    Solve {
        /// Input image path
        input: PathBuf,
        /// Output image path (if omitted, runs preview/check only without writing)
        #[arg(short, long)]
        output: Option<PathBuf>,
        /// Optional path to a Job JSON file matching schema v1
        #[arg(long)]
        job: Option<PathBuf>,
        /// Input type preset defaults
        #[arg(long, value_enum, default_value_t = CliInputType::Photo)]
        input_type: CliInputType,
        /// Target width
        #[arg(long)]
        width: Option<f64>,
        /// Target height
        #[arg(long)]
        height: Option<f64>,
        /// Dimension unit
        #[arg(long, value_enum)]
        unit: Option<CliUnit>,
        /// Target DPI
        #[arg(long)]
        dpi: Option<u32>,
        /// Minimum file size in KB
        #[arg(long)]
        min_kb: Option<f64>,
        /// Maximum file size in KB
        #[arg(long)]
        max_kb: Option<f64>,
        /// Output format
        #[arg(long, value_enum)]
        format: Option<CliFormat>,
        /// Allow benign metadata padding when below minKB at full quality
        #[arg(long)]
        pad_to_min: bool,
        /// Clean white paper shadows (for signatures)
        #[arg(long)]
        signature_clean: bool,
        /// Print machine-readable JSON output
        #[arg(long)]
        json: bool,
    },
    /// List available starter and saved profiles
    Profiles {
        #[arg(long)]
        json: bool,
    },
}

fn main() -> ExitCode {
    let cli = Cli::parse();

    match cli.command {
        Commands::Inspect { input, json } => match inspect_file(&input) {
            Ok(mut info) => {
                if json {
                    // Omit large base64 preview payload in CLI JSON output for readability
                    info.preview_data_url =
                        format!("<data-url {}x{}>", info.preview_width, info.preview_height);
                    println!("{}", serde_json::to_string_pretty(&info).unwrap());
                } else {
                    println!(
                        "{}: {} | {} x {} px (raw {} x {}, EXIF orient {}) | {} | {} bytes",
                        info.file_name,
                        info.detected_format,
                        info.width,
                        info.height,
                        info.raw_width,
                        info.raw_height,
                        info.exif_orientation,
                        info.color_type,
                        info.file_size_bytes
                    );
                }
                ExitCode::SUCCESS
            }
            Err(err) => {
                eprintln!(
                    "[{}] {} — {}",
                    err.code.as_str(),
                    err.message,
                    err.suggested_fix
                );
                ExitCode::FAILURE
            }
        },
        Commands::Solve {
            input,
            output,
            job: job_path,
            input_type,
            width,
            height,
            unit,
            dpi,
            min_kb,
            max_kb,
            format,
            pad_to_min,
            signature_clean,
            json,
        } => {
            let mut job = if let Some(path) = job_path {
                match fs::read_to_string(&path)
                    .and_then(|s| serde_json::from_str::<Job>(&s).map_err(std::io::Error::other))
                {
                    Ok(j) => j,
                    Err(e) => {
                        eprintln!("Failed to read job JSON: {e}");
                        return ExitCode::FAILURE;
                    }
                }
            } else {
                match input_type {
                    CliInputType::Photo => Job::default_photo(),
                    CliInputType::Signature => Job::default_signature(),
                }
            };

            if let Some(w) = width {
                job.size.width = w;
            }
            if let Some(h) = height {
                job.size.height = h;
            }
            if let Some(u) = unit {
                job.size.unit = match u {
                    CliUnit::Px => Unit::Px,
                    CliUnit::Cm => Unit::Cm,
                    CliUnit::Mm => Unit::Mm,
                    CliUnit::Inch => Unit::Inch,
                };
            }
            if let Some(d) = dpi {
                job.size.dpi = d;
            }
            if min_kb.is_some() {
                job.file_size.min_kb = min_kb;
            }
            if max_kb.is_some() {
                job.file_size.max_kb = max_kb;
            }
            if pad_to_min {
                job.file_size.pad_to_min = true;
            }
            if signature_clean {
                job.input_type = InputType::Signature;
                job.appearance.signature_clean = true;
            }
            if let Some(f) = format {
                job.output.format = match f {
                    CliFormat::Jpg => OutputFormat::Jpg,
                    CliFormat::Png => OutputFormat::Png,
                };
            }

            if let Some(dst) = output {
                match export_job(&input, &job, &dst) {
                    Ok(res) => {
                        if json {
                            println!("{}", serde_json::to_string_pretty(&res).unwrap());
                        } else {
                            println!(
                                "PASS -> {} ({} x {} px @ {} DPI, {:.1} KB / {} B, {})",
                                res.output_path,
                                res.output_width,
                                res.output_height,
                                res.dpi,
                                res.output_kb,
                                res.output_bytes,
                                res.format.label()
                            );
                        }
                        ExitCode::SUCCESS
                    }
                    Err(err) => {
                        if json {
                            eprintln!("{}", serde_json::to_string_pretty(&err).unwrap());
                        } else {
                            eprintln!(
                                "FAIL [{}] {} — {}",
                                err.code.as_str(),
                                err.message,
                                err.suggested_fix
                            );
                        }
                        ExitCode::FAILURE
                    }
                }
            } else {
                match preview_job(&input, &job) {
                    Ok(mut res) => {
                        if json {
                            res.preview_data_url = "<omitted>".to_string();
                            println!("{}", serde_json::to_string_pretty(&res).unwrap());
                        } else {
                            let status = if res.validation.passed {
                                "PASS"
                            } else {
                                "FAIL"
                            };
                            println!(
                                "{status}: {} x {} px @ {} DPI, {:.1} KB ({} B), {}",
                                res.output_width,
                                res.output_height,
                                res.dpi,
                                res.estimated_kb,
                                res.estimated_bytes,
                                res.format.label()
                            );
                            if let Some(c) = &res.validation.conflict {
                                println!("Conflict: {} | Fix: {}", c.reason, c.suggested_fix);
                            }
                        }
                        if res.validation.passed {
                            ExitCode::SUCCESS
                        } else {
                            ExitCode::FAILURE
                        }
                    }
                    Err(err) => {
                        eprintln!(
                            "[{}] {} — {}",
                            err.code.as_str(),
                            err.message,
                            err.suggested_fix
                        );
                        ExitCode::FAILURE
                    }
                }
            }
        }
        Commands::Profiles { json } => match list_profiles() {
            Ok(profiles) => {
                if json {
                    println!("{}", serde_json::to_string_pretty(&profiles).unwrap());
                } else {
                    for p in profiles {
                        println!(
                            "[{}] {} ({}) - {}",
                            if p.built_in { "built-in" } else { "saved" },
                            p.name,
                            p.id,
                            p.description
                        );
                    }
                }
                ExitCode::SUCCESS
            }
            Err(err) => {
                eprintln!(
                    "[{}] {} — {}",
                    err.code.as_str(),
                    err.message,
                    err.suggested_fix
                );
                ExitCode::FAILURE
            }
        },
    }
}
