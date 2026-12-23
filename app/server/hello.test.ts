import { test } from 'node:test'
import assert from 'node:assert/strict'
import { first, greet, inDays, longest, news, quip } from '../web/src/hello.ts'
test('people are greeted by the name they go by, not an initial', () => {
  for (const [n, f] of [['M. Mithul Raj', 'Mithul'], ['K. Gopi', 'Gopi'], ['E. Dharshini', 'Dharshini'], ['Gopinath R', 'Gopinath'], ['Vishal D', 'Vishal'], ['Aaron Immanuel Israel S', 'Aaron'], ['Al Bo', 'Al'], ['  Thejasree ', 'Thejasree'], ['J', 'J']]) assert.equal(first(n), f)
})
test('the greeting follows the clock', () => { assert.deepEqual([2, 9, 13, 20].map(h => greet('Sai', h)), ['Still up, Sai?', 'Good morning, Sai.', 'Good afternoon, Sai.', 'Good evening, Sai.']) })
test('days are calendar days', () => {
  const now = new Date(2026, 11, 23, 23, 0)
  assert.equal(inDays(new Date(2026, 11, 24, 9), now), 'tomorrow'); assert.equal(inDays(new Date(2026, 11, 23, 23, 30), now), 'today'); assert.equal(inDays(new Date(2026, 11, 27, 1), now), 'in 4 days')
})
test('the line says what is going on', () => {
  const now = new Date(2026, 11, 23, 12), at = new Date(2026, 11, 26, 18).toISOString(), e = { id: 1, title: 'Hack Night', status: 'open', starts_at: at }
  assert.deepEqual(news({ things: 3, late: 0, event: e }, now), { lead: '3 things to finish.', more: 'Hack Night is in 3 days.' })
  assert.equal(news({ things: 1, late: 1 }, now).lead, '1 thing to finish, and it’s late.'); assert.equal(news({ things: 3, late: 1 }, now).lead, '3 things to finish, and one is late.'); assert.equal(news({ things: 2, late: 2 }, now).lead, '2 things to finish, and they’re all late.')
  assert.deepEqual(news({ things: 0, late: 0, event: { ...e, status: 'live' } }, now), { lead: 'Hack Night is happening now.', more: '' })
  assert.deepEqual(news({ things: 0, late: 0, event: { ...e, starts_at: null } }, now), { lead: 'Nothing’s waiting on you.', more: '' })
})
test('the longest word sets the headline size', () => { assert.equal(longest('Welcome, Venkatasubramanian.'), 19); assert.equal(longest('You’re in, Al.'), 6) })
test('the daily line holds all day, and can be their own words', () => {
  const at = (d: number, h: number) => new Date(2026, 11, d, h), me = { team: 'tech', late: 'Fixing one semicolon.' }, week = [21, 22, 23].map(d => quip(me, at(d, 9)))
  assert.equal(week.filter(x => x == 'You at 2:07 AM: “Fixing one semicolon.”').length, 1)
  for (const d of [21, 22, 23]) assert.equal(quip(me, at(d, 0)), quip(me, at(d, 23)))
  assert.notEqual(quip({ team: 'tech' }, at(21, 9)), quip({ team: 'tech' }, at(22, 9))); assert.ok(quip({ team: 'a-new-team' }, at(21, 9))); assert.ok(quip({ team: null, late: '  ' }, at(21, 9)))
})
