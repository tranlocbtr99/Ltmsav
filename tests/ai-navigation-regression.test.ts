import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('AI transaction entry remains visible and routes to the AI screen', () => {
  const shell = readFileSync('src/ui/Shell.tsx', 'utf8');
  const app = readFileSync('src/App.tsx', 'utf8');
  const aiScreen = readFileSync('src/screens/AiScreen.tsx', 'utf8');

  assert.match(shell, /id:\s*'ai',\s*label:\s*'AI'/);
  assert.match(app, /screen === 'ai'/);
  assert.match(app, /<AiScreen\b/);
  assert.match(app, /onAddTransaction=\{handleAddTx\}/);
  assert.match(aiScreen, /processAiMessage\(/);
  assert.match(aiScreen, /onAddTransaction\(\{/);
});

test('AI shortcut on home still opens AI screen', () => {
  const home = readFileSync('src/screens/HomeScreen.tsx', 'utf8');
  assert.match(home, /onNavigate\('ai'\)/);
});
