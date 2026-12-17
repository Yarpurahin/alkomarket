module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/unit/**/*.test.ts'],
  transform: { '^.+\\.ts$': '<rootDir>/tests/jest-transform.cjs' },
  collectCoverageFrom: ['shared/validation.ts', 'shared/cart.ts'],
  coverageThreshold: { global: { branches: 60, functions: 60, lines: 60, statements: 60 } },
};
