import base from "@bdx/eslint-config";

export default [
  ...base,
  {
    ignores: [
      "**/dist/**",
      "**/.cache/**",
      "**/artifacts/**",
      "**/node_modules/**"
    ]
  }
];
