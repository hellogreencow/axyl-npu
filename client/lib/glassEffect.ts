import React from "react";
import { View, ViewProps, Platform } from "react-native";

let glassModule: any = null;
let moduleLoaded = false;

function loadGlassModule() {
  if (moduleLoaded) return glassModule;
  moduleLoaded = true;

  if (Platform.OS !== "ios") return null;

  try {
    glassModule = require("expo-glass-effect");
  } catch (e) {
    glassModule = null;
  }

  return glassModule;
}

export function safeIsLiquidGlassAvailable(): boolean {
  try {
    const mod = loadGlassModule();
    if (mod && typeof mod.isLiquidGlassAvailable === "function") {
      return mod.isLiquidGlassAvailable();
    }
    return false;
  } catch {
    return false;
  }
}

export function SafeGlassView(props: ViewProps & { children?: React.ReactNode }) {
  try {
    const mod = loadGlassModule();
    if (mod && mod.GlassView) {
      return React.createElement(mod.GlassView, props);
    }
  } catch {}
  return React.createElement(View, props);
}
