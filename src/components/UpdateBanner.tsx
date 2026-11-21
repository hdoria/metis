import {
	Download,
	ArrowSquareOut as ExternalLink,
	ArrowsClockwise as RefreshCw,
	X,
} from "@phosphor-icons/react";
import { type CSSProperties, useEffect } from "react";
import type { UpdateActions, UpdateStatus } from "../hooks/useUpdater";
import { restartApp } from "../hooks/useUpdater";
import { type AppLocale, translate } from "../lib/i18n";
import { openExternalUrl } from "../utils/url";
import { Button } from "./ui/button";

const RELEASE_NOTES_URL = "https://github.com/hdoria/metis/releases";

interface UpdateBannerProps {
	status: UpdateStatus;
	actions: UpdateActions;
	locale?: AppLocale;
}

type VisibleUpdateStatus = Exclude<UpdateStatus, { state: "idle" }>;

function isUpdateBannerVisible(
	status: UpdateStatus,
): status is VisibleUpdateStatus {
	return status.state !== "idle";
}

const bannerStyle = {
	display: "flex",
	alignItems: "center",
	gap: 10,
	padding: "6px 12px",
	background: "var(--fill-primary)",
	borderBottom: "none",
	fontSize: 13,
	color: "var(--text-on-fill)",
	flexShrink: 0,
} satisfies CSSProperties;

const iconStyle = {
	color: "var(--text-on-fill)",
	flexShrink: 0,
} satisfies CSSProperties;

const primaryActionStyle = {
	marginLeft: "auto",
	padding: "3px 10px",
	background: "var(--text-on-fill)",
	color: "var(--fill-primary)",
	fontSize: 12,
	fontWeight: 500,
} satisfies CSSProperties;

const dismissButtonStyle = {
	color: "var(--text-on-fill)",
	display: "flex",
	padding: 2,
} satisfies CSSProperties;

const progressTrackStyle = {
	flex: 1,
	maxWidth: 200,
	height: 4,
	background: "var(--fill-primary-hover)",
	borderRadius: 2,
	overflow: "hidden",
} satisfies CSSProperties;

const progressTextStyle = {
	fontSize: 11,
	color: "var(--text-on-fill)",
} satisfies CSSProperties;

const readyIconStyle = {
	color: "var(--text-on-fill)",
	flexShrink: 0,
} satisfies CSSProperties;

function renderAvailableContent(
	status: Extract<VisibleUpdateStatus, { state: "available" }>,
	actions: UpdateActions,
	locale: AppLocale,
) {
	return (
		<>
			<Download size={14} style={iconStyle} />
			<span>
				<strong>Métis {status.displayVersion}</strong>{" "}
				{translate(locale, "update.available")}
			</span>
			<Button
				type="button"
				variant="link"
				size="xs"
				data-testid="update-release-notes"
				onClick={actions.openReleaseNotes}
				style={{ color: "var(--text-on-fill)", padding: 0, height: "auto" }}
			>
				{translate(locale, "update.releaseNotes")} <ExternalLink size={11} />
			</Button>
			<Button
				type="button"
				size="xs"
				data-testid="update-now-btn"
				onClick={actions.startDownload}
				style={primaryActionStyle}
			>
				{translate(locale, "update.updateNow")}
			</Button>
			<Button
				type="button"
				variant="ghost"
				size="icon-xs"
				data-testid="update-dismiss"
				onClick={actions.dismiss}
				style={dismissButtonStyle}
				aria-label={translate(locale, "update.dismiss")}
			>
				<X size={14} />
			</Button>
		</>
	);
}

function renderCheckingContent(locale: AppLocale) {
	return (
		<>
			<RefreshCw
				size={14}
				style={{ ...iconStyle, animation: "spin 1s linear infinite" }}
			/>
			<span>{translate(locale, "update.checking")}</span>
		</>
	);
}

function renderDownloadingContent(
	status: Extract<VisibleUpdateStatus, { state: "downloading" }>,
	locale: AppLocale,
) {
	return (
		<>
			<RefreshCw
				size={14}
				style={{ ...iconStyle, animation: "spin 1s linear infinite" }}
			/>
			<span>
				{translate(locale, "update.downloading", {
					version: status.displayVersion,
				})}
			</span>
			<div style={progressTrackStyle}>
				<div
					data-testid="update-progress"
					style={{
						width: `${Math.round(status.progress * 100)}%`,
						height: "100%",
						background: "var(--text-on-fill)",
						borderRadius: 2,
						transition: "width 0.2s ease",
					}}
				/>
			</div>
			<span style={progressTextStyle}>
				{Math.round(status.progress * 100)}%
			</span>
		</>
	);
}

function renderReadyContent(
	status: Extract<VisibleUpdateStatus, { state: "ready" }>,
	locale: AppLocale,
) {
	return (
		<>
			<RefreshCw size={14} style={readyIconStyle} />
			<span>
				<strong>Métis {status.displayVersion}</strong>{" "}
				{translate(locale, "update.readyRestart")}
			</span>
			<Button
				type="button"
				size="xs"
				data-testid="update-restart-btn"
				onClick={restartApp}
				style={{
					...primaryActionStyle,
					background: "var(--fill-success)",
					color: "var(--text-on-fill)",
				}}
			>
				{translate(locale, "update.restartNow")}
			</Button>
		</>
	);
}

function renderErrorContent(
	status: Extract<VisibleUpdateStatus, { state: "error" }>,
	actions: UpdateActions,
	locale: AppLocale,
) {
	const messageKey =
		status.kind === "package"
			? "update.error.package"
			: status.kind === "check"
				? "update.error.check"
				: "update.error.download";
	return (
		<>
			<span>{translate(locale, messageKey)}</span>
			{status.kind === "package" && (
				<Button
					type="button"
					variant="link"
					size="xs"
					onClick={() => openExternalUrl(RELEASE_NOTES_URL)}
					style={{ color: "var(--text-on-fill)", padding: 0, height: "auto" }}
				>
					{translate(locale, "update.releaseNotes")} <ExternalLink size={11} />
				</Button>
			)}
			<Button
				type="button"
				variant="ghost"
				size="icon-xs"
				data-testid="update-dismiss"
				onClick={actions.dismiss}
				style={dismissButtonStyle}
				aria-label={translate(locale, "update.dismiss")}
			>
				<X size={14} />
			</Button>
		</>
	);
}

function renderBannerContent(
	status: VisibleUpdateStatus,
	actions: UpdateActions,
	locale: AppLocale,
) {
	switch (status.state) {
		case "checking":
			return renderCheckingContent(locale);
		case "available":
			return renderAvailableContent(status, actions, locale);
		case "downloading":
			return renderDownloadingContent(status, locale);
		case "ready":
			return renderReadyContent(status, locale);
		case "error":
			return renderErrorContent(status, actions, locale);
	}
}

export function UpdateBanner({ status, actions, locale = "en" }: UpdateBannerProps) {
  const updateVisible = isUpdateBannerVisible(status);
  useEffect(() => {
    const appShell = document.querySelector<HTMLElement>(".app-shell");
    appShell?.style.setProperty("--ai-workspace-floating-button-bottom", updateVisible ? "80px" : "2.75rem");
  }, [updateVisible]);
  return <div data-testid="bottom-banner-stack" style={{ display: "flex", flexDirection: "column", flexShrink: 0 }}>
    {updateVisible && <div data-testid="update-banner" style={bannerStyle}>{renderBannerContent(status, actions, locale)}</div>}
  </div>;
}
