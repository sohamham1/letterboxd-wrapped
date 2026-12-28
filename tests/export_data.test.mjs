import {test} from 'node:test'
import assert from 'node:assert/strict'
import JSZip from 'jszip'
import {inspectExport, greetingName} from '../frontend/src/utils/exportData.js'
const diary = 'Date,Name,Year,Rating,Rewatch,Watched Date\n2026-01-02,Anora,2024,4.5,Yes,2026-01-01\n2025-01-01,Movie,2020,,No,2025-01-01\n'
async function archive(content, profile) {
  const zip = new JSZip()
  zip.file('export/diary.csv',content)
  if (profile !== undefined) zip.file('export/profile.csv',profile)
  return zip.generateAsync({type:'nodebuffer'})
}
test('nested export, correct watch year, half stars, optional profile',async()=>{
  const data=await inspectExport(await archive(diary,'Username,Given Name,Family Name\nfilm_fan,,\n'))
  assert.equal(data.username,'film_fan')
  assert.equal(data.realName,'')
  assert.deepEqual(data.counts,{2025:1,2026:1})
  assert.equal(data.entries[0].rating,9)
  assert.equal(data.entries[0].rewatch,true)
})
test('anonymous and personalized greeting',async()=>{
  const data=await inspectExport(await archive(diary))
  assert.equal(greetingName(data),'')
  assert.equal(greetingName({username:'film_fan'}),'film_fan')
  assert.equal(greetingName({username:'film_fan',real_name:'Film Fan'}),'Film Fan')
})
test('reject bad dates and ratings, empty years and wrong files',async()=>{
  for (const content of [diary.replace('2026-01-01','2026-02-30'),diary.replace('4.5','7'), 'Name,Date\nFilm,2019-01-01', 'Foo,Bar\n1,2']) {
    await assert.rejects(inspectExport(await archive(content)))
  }
  await assert.rejects(inspectExport(Buffer.from('invalid zip')))
})
test('invalid optional profile does not discard valid diary',async()=>{
  const data=await inspectExport(await archive(diary,'Name,Email\nA,a@example.com'))
  assert.equal(data.username,'user')
  assert.ok(data.profileWarning)
  assert.equal(data.entries.length,2)
})
