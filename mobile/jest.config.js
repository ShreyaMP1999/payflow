module.exports = {
  preset: "jest-expo",
  testEnvironmentOptions: {customExportConditions:["node","require"]},
  testMatch: ["**/__tests__/**/*.test.ts?(x)"],
};
