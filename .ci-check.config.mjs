import config from './playwright.config.mjs';

const localConfig = {
  ...config,
  webServer: undefined,
  retries: 0,
  use: { ...config.use, baseURL: 'http://localhost:3000' },
};

export default localConfig;
