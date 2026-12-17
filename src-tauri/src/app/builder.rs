use crate::app::state::AppState;
use crate::commands::{
    app as app_cmds, cli as cli_cmds, debug_db, engine,
    persistence::{
        core, external_api, holidays, locale, patches, project, settings, task, time_log, ui_state,
        webhook_queue,
    },
    window, workflow as workflow_cmds,
};
use crate::common::constants::*;
use crate::tray;
use crate::types::{FrontendEvent, LayoutVariant};
use crate::workflows::WorkflowDaemon;

use tauri::{
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager,
};

pub fn create_builder() -> tauri::Builder<tauri::Wry> {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            engine::start_timer,
            engine::stop_timer,
            engine::resume_timer,
            engine::switch_timer,
            engine::get_active_logs,
            engine::get_task_elapsed,
            engine::get_project_elapsed,
            engine::get_elapsed_range,
            engine::get_range_metrics,
            engine::edit_time_log,
            engine::get_project_statistics,
            engine::get_computed_metrics,
            engine::billing_resolve_effective_rate,
            engine::billing_calculate_range,
            core::get_state,
            core::override_state,
            core::reset,
            project::add,
            project::toggle_archive,
            project::update_project,
            project::rename_project,
            project::delete_project,
            task::create,
            task::update_task,
            task::delete,
            task::toggle_complete,
            task::rename_task,
            task::get_task_project_id,
            task::get_subtasks,
            settings::get,
            settings::save,
            settings::get_runtime_configs,
            settings::save_runtime_config,
            time_log::get_for_task,
            time_log::close_active_by_project,
            time_log::close_all_active,
            time_log::insert,
            time_log::query_active,
            time_log::get_all,
            time_log::delete_time_log,
            holidays::get_holidays,
            holidays::save_holidays,
            patches::get_patches,
            patches::save_patches,
            ui_state::get_current_project_id,
            ui_state::save_current_project_id,
            ui_state::get_last_non_compact_variant,
            ui_state::save_last_non_compact_variant,
            ui_state::get_project_order,
            ui_state::save_project_order,
            ui_state::get_last_tracked_task_id,
            ui_state::save_last_tracked_task_id,
            external_api::get_external_api_settings,
            external_api::save_external_api_settings,
            locale::get_locale_pref,
            locale::save_locale_pref,
            locale::get_locale,
            locale::save_locale,
            locale::get_custom_translations,
            locale::save_custom_translations,
            webhook_queue::enqueue_webhook,
            webhook_queue::get_pending_webhooks,
            webhook_queue::update_webhook_status,
            webhook_queue::delete_webhook,
            webhook_queue::clear_webhook_queue,
            webhook_queue::get_webhook_queue_stats,
            window::set_layout_variant,
            window::resize,
            window::set_always_on_top,
            window::minimize,
            window::close,
            window::hide,
            window::show,
            window::set_resizable,
            app_cmds::exit_app,
            app_cmds::set_minimize_to_tray,
            workflow_cmds::workflow_get_config,
            workflow_cmds::workflow_save_config,
            workflow_cmds::workflow_get_status,
            workflow_cmds::workflow_check_rules,
            workflow_cmds::workflow_start_daemon,
            workflow_cmds::workflow_stop_daemon,
            debug_db::debug_get_tables,
            debug_db::debug_get_table_rows,
            debug_db::debug_update_cell,
            cli_cmds::cli_execute
        ])
        .setup(|app| setup_app(app).map_err(Into::into))
        .on_window_event(handle_window_event)
}

#[derive(Debug, thiserror::Error)]
pub enum AppSetupError {
    #[error("I/O error during app setup: {0}")]
    Io(#[from] std::io::Error),
    #[error("Tauri framework error: {0}")]
    Tauri(#[from] tauri::Error),
    #[error("Persistence error: {0}")]
    Persistence(#[from] crate::persistence::error::PersistenceError),
}

fn setup_app(app: &mut tauri::App) -> Result<(), AppSetupError> {
    let db_path = crate::common::paths::resolve_db_path(None)?;
    let csv_directory = crate::common::paths::get_default_csv_dir(&db_path);
    std::fs::create_dir_all(&csv_directory)?;

    let persistence_config = crate::persistence::PersistenceConfig {
        db_path,
        csv_directory,
    };
    let persistence =
        std::sync::Arc::new(crate::persistence::Persistence::new(&persistence_config)?);

    let initial_settings = persistence.settings.get()?;
    let initial_minimize_to_tray = initial_settings.minimize_to_tray.unwrap_or(true);
    let initial_gui_variant = initial_settings
        .gui_variant
        .as_deref()
        .and_then(LayoutVariant::from_str_opt)
        .unwrap_or_default();
    let initial_always_on_top = if initial_gui_variant == LayoutVariant::Compact {
        initial_settings.always_on_top_small.unwrap_or(false)
    } else {
        initial_settings.always_on_top_main.unwrap_or(false)
    };

    let initial_locale_str = persistence.locale.get_locale()?;
    let initial_locale = if initial_locale_str.is_empty() {
        None
    } else {
        Some(crate::types::Locale::from_sys_lang(&initial_locale_str))
    };

    let (tray_menu, tray_handles) = tray::build_tray_menu(
        app,
        initial_gui_variant,
        initial_always_on_top,
        initial_minimize_to_tray,
        initial_locale,
    )?;

    let app_handle = app.handle().clone();
    let workflow_daemon = std::sync::Arc::new(WorkflowDaemon::new(Some(std::sync::Arc::new(
        move |event, payload| {
            let _ = app_handle.emit(event, payload);
        },
    ))));
    workflow_daemon.start(persistence.clone());

    app.manage(AppState {
        persistence,
        was_maximized: std::sync::atomic::AtomicBool::new(false),
        minimize_to_tray: std::sync::atomic::AtomicBool::new(initial_minimize_to_tray),
        tray_handles: Some(tray_handles),
        workflow_daemon,
    });

    let tray = TrayIconBuilder::with_id("main_tray")
        .icon(app.default_window_icon().unwrap().clone())
        .tooltip(APP_NAME)
        .menu(&tray_menu)
        .on_menu_event(tray::handle_menu_event)
        .on_tray_icon_event(handle_tray_icon_event)
        .build(app);
    let _tray = handle_tray_build_result(tray)?;

    Ok(())
}

#[cfg(target_os = "linux")]
fn handle_tray_build_result(
    result: tauri::Result<tauri::tray::TrayIcon<tauri::Wry>>,
) -> Result<Option<tauri::tray::TrayIcon<tauri::Wry>>, AppSetupError> {
    match result {
        Ok(tray) => Ok(Some(tray)),
        Err(error) => {
            // Headless sessions such as the desktop smoke have no StatusNotifier
            // host, so the app must remain usable without a system tray icon.
            eprintln!("Warning: failed to create the system tray icon: {error}");
            Ok(None)
        }
    }
}

#[cfg(not(target_os = "linux"))]
fn handle_tray_build_result(
    result: tauri::Result<tauri::tray::TrayIcon<tauri::Wry>>,
) -> Result<Option<tauri::tray::TrayIcon<tauri::Wry>>, AppSetupError> {
    Ok(Some(result?))
}

fn handle_tray_icon_event(tray: &tauri::tray::TrayIcon, event: TrayIconEvent) {
    if let TrayIconEvent::Click {
        button: MouseButton::Left,
        button_state: MouseButtonState::Up,
        ..
    } = event
    {
        if let Some(window) = tray.app_handle().get_webview_window("main") {
            let _ = window.show();
            let _ = window.set_focus();
        }
    }
}

fn handle_window_event(window: &tauri::Window, event: &tauri::WindowEvent) {
    let state = window.state::<AppState>();
    match event {
        tauri::WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            if state
                .minimize_to_tray
                .load(std::sync::atomic::Ordering::Relaxed)
            {
                let _ = window.hide();
            } else {
                window.app_handle().exit(0);
            }
        }
        tauri::WindowEvent::Resized(_) => {
            let is_max = window.is_maximized().unwrap_or(false);
            let was_max = state
                .was_maximized
                .load(std::sync::atomic::Ordering::Relaxed);

            if is_max && !was_max {
                state
                    .was_maximized
                    .store(true, std::sync::atomic::Ordering::Relaxed);
                let _ = window
                    .app_handle()
                    .emit(FrontendEvent::NativeWindowMaximized.as_str(), ());
            } else if !is_max && was_max {
                state
                    .was_maximized
                    .store(false, std::sync::atomic::Ordering::Relaxed);
                let _ = window
                    .app_handle()
                    .emit(FrontendEvent::NativeWindowRestored.as_str(), ());
            } else if let Ok(true) = window.is_minimized() {
                let _ = window.unminimize();
                let _ = window
                    .app_handle()
                    .emit(FrontendEvent::NativeWindowMinimized.as_str(), ());
            } else if !is_max {
                if let Ok(size) = window.inner_size() {
                    let scale_factor = window.scale_factor().unwrap_or(1.0);
                    let logical_width = size.width as f64 / scale_factor;
                    let logical_height = size.height as f64 / scale_factor;
                    let _ = window.app_handle().emit(
                        FrontendEvent::NativeWindowResized.as_str(),
                        (logical_width, logical_height),
                    );
                }
            }
        }
        _ => {}
    }
}

pub fn run_tauri() {
    create_builder()
        .run(tauri::generate_context!())
        .expect(APP_ERROR);
}
