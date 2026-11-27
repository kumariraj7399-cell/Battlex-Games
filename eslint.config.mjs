import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'php_mysql_blueprint/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
