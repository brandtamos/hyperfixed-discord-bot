// The same results on every machine: far from UTC, so that a test notices code that uses the local time,
// and without the settings in the .env of a bot that runs here
process.env.TZ = 'Pacific/Auckland';
process.env.MOD_ROLE_ID = '';

module.exports = {
  testEnvironment: 'node',
};
