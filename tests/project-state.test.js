const test = require('node:test');
const assert = require('node:assert/strict');

const { createMatchProject, resizeSections } = require('../renderer/match-project');

test('creates a three-section project by default', () => {
  const project = createMatchProject();

  assert.equal(project.sectionCount, 3);
  assert.equal(project.sections.length, 3);
  assert.equal(project.events.length, 0);
});

test('adds a fourth section without changing existing boundaries', () => {
  const project = createMatchProject({
    sections: [
      { id: 'q1', name: '第一节', startSeconds: 10, endSeconds: 100 },
      { id: 'q2', name: '第二节', startSeconds: 120, endSeconds: 220 },
      { id: 'q3', name: '第三节', startSeconds: 240, endSeconds: 340 },
    ],
  });
  const resized = resizeSections(project, 4);

  assert.equal(resized.sectionCount, 4);
  assert.deepEqual(resized.sections.slice(0, 3), project.sections);
  assert.deepEqual(resized.sections[3], { id: 'q4', name: '第四节', startSeconds: 0, endSeconds: 0 });
});

