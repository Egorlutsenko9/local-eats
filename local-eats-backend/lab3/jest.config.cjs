module.exports = {
  rootDir: "..",
  testEnvironment: "node",
  testRegex: "lab3.*tests.*\\.spec\\.ts$",
  transform: {
    "^.+\\.ts$": ["ts-jest", { tsconfig: "<rootDir>/tsconfig.json" }],
  },
  collectCoverageFrom: [
    "src/modules/orders/domain/policies/delivery-offer.ts",
    "src/modules/orders/application/services/delivery-offer.service.ts",
    "src/modules/orders/domain/entities/order-item.entity.ts",
    "src/modules/customers/domain/value-objects/customer-display-name.vo.ts",
    "src/modules/notifications/application/event-handlers/on-order-status-changed.handler.ts",
    "lab3/fixtures/sqlite-delivery-offer.repository.ts",
    "lab3/fixtures/sqlite-order.repository.ts",
    "src/modules/customers/domain/errors/invalid-customer-display-name.error.ts",
  ],
  coverageDirectory: "<rootDir>/lab3/coverage",
  coverageReporters: ["text", "html", "json-summary", "lcov"],
  coverageThreshold: {
    global: { statements: 80, branches: 80, functions: 80, lines: 80 },
  },
};
