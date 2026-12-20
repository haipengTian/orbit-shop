import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readWorkspace, updateWorkspace, saveProject, filterProjects, removeProject, initialWorkspace } from '../lib/starter/model';

function storage() { const map = new Map<string, string>(); return { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => { map.set(key, value); } }; }
test('首次读取保留示例项目，不写入浏览器', () => { const s = storage(); assert.equal(readWorkspace(s).data.projects.length, 6); assert.equal(s.getItem('credit-ui:v1'), null); });
test('创建、编辑、删除项目且不修改原列表', () => { const before = initialWorkspace.projects; const created = saveProject(before, { ...before[0], id: 'test', name: '测试项目' }); assert.equal(created.length, 7); const edited = saveProject(created, { ...created[0], name: '更新后的项目' }); assert.equal(edited.length, 7); assert.equal(edited[0].name, '更新后的项目'); assert.equal(removeProject(edited, 'test').length, 6); assert.equal(before.length, 6); });
test('项目名不能为空', () => { assert.throws(() => saveProject([], { ...initialWorkspace.projects[0], name: '   ' }), /项目名称/); });
test('关键词与状态筛选可组合', () => { const now = Date.now(); const list = filterProjects(initialWorkspace.projects, '组件', 'active', now); assert.ok(list.length > 0); assert.ok(list.every(p => p.name.includes('组件') || p.description.includes('组件'))); assert.equal(filterProjects(initialWorkspace.projects, '不存在的关键词', 'all', now).length, 0); });
test('偏好更新合并最新存储，不覆盖另一个标签页的项目', () => { const s = storage(); updateWorkspace(s, old => ({ ...old, projects: saveProject(old.projects, { ...old.projects[0], id: 'external' }) })); updateWorkspace(s, old => ({ ...old, name: '新名字' })); assert.equal(readWorkspace(s).data.projects.length, 7); assert.equal(readWorkspace(s).data.name, '新名字'); });
test('异常原始数据只在明确保存时备份，读取不覆盖', () => { const s = storage(); s.setItem('credit-ui:v1', '{broken'); assert.ok(readWorkspace(s).warning); assert.equal(s.getItem('credit-ui:v1'), '{broken'); updateWorkspace(s, old => ({ ...old, name: '恢复后' })); assert.equal(s.getItem('credit-ui:recovery'), '{broken'); assert.equal(readWorkspace(s).data.name, '恢复后'); });

test('浏览器拒绝获取存储对象时仍可显示示例', () => { let called = false; const result = readWorkspace(() => { called = true; throw new Error('SecurityError'); }); assert.equal(called, true); assert.equal(result.data.projects.length, 6); assert.ok(result.warning); });
