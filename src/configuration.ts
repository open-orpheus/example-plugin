import type { ConfigurationModule } from "@open-orpheus/plugin-api/configuration";
import { connect } from "@open-orpheus/plugin-api/client";

import type { ExamplePluginApi, PlaybackState } from "./shared/playback";

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00.0";
  const minutes = Math.floor(seconds / 60);
  const rest = (seconds % 60).toFixed(1).padStart(4, "0");
  return `${minutes}:${rest}`;
}

export const mount: ConfigurationModule["mount"] = (root) => {
  // The host activates the plugin-manager preload realm (which mounts this
  // plugin's API) before mounting this module, so the surface already exists.
  const api = connect<ExamplePluginApi>("examplePlugin");

  const greeting = document.createElement("p");
  greeting.style.fontWeight = "bold";
  greeting.textContent = "Example configuration";
  void api.getGreeting().then((value) => {
    greeting.textContent = value;
  });

  const versionsRow = document.createElement("p");
  versionsRow.style.margin = "4px 0";
  const versions = (window as unknown as { examplePluginVersions?: NodeJS.ProcessVersions })
    .examplePluginVersions;
  versionsRow.textContent = versions
    ? `运行环境：Electron ${versions.electron} · Chromium ${versions.chrome} · Node ${versions.node}`
    : "运行环境：不可用";

  const timeRow = document.createElement("p");
  const lineRow = document.createElement("p");
  const stateRow = document.createElement("p");
  for (const row of [timeRow, lineRow, stateRow]) {
    row.style.margin = "4px 0";
  }

  const timeValue = document.createElement("span");
  const lineValue = document.createElement("span");
  const stateValue = document.createElement("span");
  timeRow.append("当前时间：", timeValue);
  lineRow.append("当前歌词：", lineValue);
  stateRow.append("状态：", stateValue);

  root.append(greeting, versionsRow, timeRow, lineRow, stateRow);

  let lastReported = Number.NaN;
  let baseTime = 0;
  let baseAt = 0;
  let disposed = false;

  const sample = async (): Promise<PlaybackState | null> => {
    const state = await api.getPlaybackState();

    // Interpolate between host time updates so the clock keeps moving.
    if (state.time !== lastReported) {
      lastReported = state.time;
      baseTime = state.time;
      baseAt = performance.now();
    }
    const elapsed = state.playing ? ((performance.now() - baseAt) / 1000) * state.playbackRate : 0;
    return { ...state, time: baseTime + elapsed };
  };

  const update = async () => {
    const state = await sample();
    if (disposed) return;

    if (!state) {
      timeValue.textContent = "不可用";
      lineValue.textContent = "不可用";
      stateValue.textContent = "插件管理器运行环境未就绪";
      return;
    }

    timeValue.textContent = formatTime(state.time);
    lineValue.textContent = state.line ?? "（无歌词）";
    stateValue.textContent = state.playing ? `播放中 ×${state.playbackRate}` : "已暂停或停止";
  };

  void update();
  const timer = window.setInterval(() => {
    void update();
  }, 100);

  return () => {
    disposed = true;
    window.clearInterval(timer);
    root.replaceChildren();
  };
};
