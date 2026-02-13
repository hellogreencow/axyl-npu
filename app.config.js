const config = require("./app.json");

const isEASBuild = process.env.EAS_BUILD === "true";

if (isEASBuild) {
  config.expo.plugins = [
    ...(config.expo.plugins || []),
    [
      "llama.rn",
      {
        enableEntitlements: true,
        entitlementsProfile: "production",
        forceCxx20: true,
      },
    ],
    [
      "expo-build-properties",
      {
        ios: {
          deploymentTarget: "15.0",
        },
      },
    ],
  ];
}

module.exports = config;
