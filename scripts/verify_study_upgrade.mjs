// A migration rehearsal entirely in ephemeral SQLite. Never resolve a real DB binding.
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

const read = path => readFileSync(path,'utf8')
const ledger = JSON.parse(read('drizzle/meta/_journal.json')).entries
const inventory = JSON.parse(read('candidate-v4/checks/inventory.json'))
const migrations = ledger.map(({tag}, i) => {
  const name = tag+'.sql'
  if(i<inventory.migrations.length) assert.equal(name,inventory.migrations[i])
  return read('drizzle/'+name)
})
const hash = data => createHash('sha256').update(data).digest('hex')
const count = (db, table) => db.prepare('SELECT count(*) n FROM '+table).get().n
const date = '2026-01-01T00:00:00.000Z'
const payload = JSON.stringify({schema:1,answer:'试答',lang:'ja'})
const blob = Buffer.from('isolated file')
const objects = new Map([['fixture:scan',blob],['fixture:recording',blob]])
function exercise(withRows) {
  const db = new DatabaseSync(':memory:')
  try {
    db.exec('CREATE TEMP TABLE progress(idx INTEGER PRIMARY KEY, checksum TEXT NOT NULL)')
    function upgrade(to,stopAt=-1) {
      for(let i=0;i<=to;i++) {
        const digest=hash(migrations[i])
        const applied=db.prepare('SELECT checksum FROM progress WHERE idx=?').get(i)
        if(applied){assert.equal(applied.checksum,digest);continue}
        db.exec('BEGIN')
        try{
          db.exec(migrations[i])
          if(i===stopAt) throw Error('interruption')
          db.prepare('INSERT INTO progress VALUES (?,?)').run(i,digest)
          db.exec('COMMIT')
        }catch(error){db.exec('ROLLBACK');throw error}
      }
    }

    if(withRows) {
      upgrade(1)
      db.prepare("INSERT INTO archive_records VALUES ('old','oral-attempt','pku','样本',?,7,?,?)").run(payload,date,date)
      db.prepare("INSERT INTO attachments VALUES ('scan','fixture:scan','sample.jpg','image/jpeg',?,?)").run(blob.length,date)
      upgrade(7)
      db.prepare("INSERT INTO oral_audio VALUES ('oral','actor-a','fixture:recording','audio/webm',?,?)").run(blob.length,date)
      for(const owner of ['actor-a','actor-b']){
        db.prepare("INSERT INTO entries(user_id,id,title,content,updated_at) VALUES (?,'n','文','初稿',?)").run(owner,date)
        db.prepare("INSERT INTO archive_records(id,kind,school_id,title,payload,owner_id,revision,created_at,updated_at) VALUES (?,'written-attempt','pku','训练',?,?,3,?,?)").run('test-'+owner,payload,owner,date,date)
      }
      // Interrupt after DDL but before marking a step. The old schema must still be readable.
      assert.throws(()=>upgrade(20,20),/interruption/)
      assert.equal(count(db,'progress'),20)
      assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE name='note_versions'").get(),undefined)
      assert.equal(count(db,'entries'),2)
      upgrade(28)
      db.exec("UPDATE entries SET content='二稿',revision=2,folder='trash' WHERE user_id='actor-a'")
      db.exec("UPDATE entries SET folder='archive' WHERE user_id='actor-b'")
      db.prepare("INSERT INTO exam_drafts VALUES ('actor-b','p',2,?)").run(JSON.stringify({answers:{1:'A'},elapsedSeconds:20,index:0}))
    }
    if(withRows){
      upgrade(35)
      db.prepare("INSERT INTO study_review_reschedules VALUES ('actor-b','error-review-old','2026-01-01','2026-01-04','old-revision',?)").run(date)
      assert.throws(()=>upgrade(36,36),/interruption/)
      assert.equal(db.prepare("SELECT name FROM pragma_table_info('study_review_reschedules') WHERE name='source_id'").get(),undefined)
      assert.equal(db.prepare("SELECT version FROM study_review_reschedules").get().version,'old-revision')
    }
    upgrade(migrations.length-1)
    upgrade(migrations.length-1)
    assert.equal(count(db,'progress'),migrations.length)
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
    for(const {name,fields} of inventory.tables){
      const columns=new Set(db.prepare('SELECT name FROM pragma_table_info(?)').all(name).map(x=>x.name))
      for(const field of fields) assert(columns.has(field),name+'.'+field)
    }
    for(const name of [...inventory.triggers,...inventory.indexes]){
      assert.ok(db.prepare('SELECT name FROM sqlite_master WHERE name=?').get(name),name)
    }
    if(!withRows) return
    const oldSchedule=db.prepare('SELECT * FROM study_review_reschedules').get()
    assert.deepEqual([oldSchedule.user_id,oldSchedule.due,oldSchedule.version,oldSchedule.source_id],['actor-b','2026-01-04','old-revision',null])
    assert.ok(db.prepare("SELECT name FROM sqlite_master WHERE name='study_review_reschedules_source_idx'").get())
    const history=db.prepare('SELECT * FROM archive_records ORDER BY id').all()
    assert.deepEqual(history.map(x=>[x.id,x.owner_id,x.revision]),[
      ['old',null,7],['test-actor-a','actor-a',3],['test-actor-b','actor-b',3],
    ])
    for(const row of history) assert.equal(hash(row.payload),hash(payload))
    const notes=db.prepare('SELECT * FROM entries ORDER BY user_id').all()
    assert.deepEqual(notes.map(n=>[n.user_id,n.content,n.revision,n.folder]),[
      ['actor-a','二稿',2,'trash'],['actor-b','初稿',1,'archive']
    ])
    const historyNotes=db.prepare('SELECT * FROM note_versions').all()
    assert.deepEqual(historyNotes.map(n=>[n.user_id,n.note_id,n.revision,n.content]),[['actor-a','n',1,'初稿']])
    for(const table of ['oral_audio','attachments']){
      const rows=db.prepare('SELECT * FROM '+table).all()
      assert.equal(rows.length,1)
      assert.equal(rows[0].owner_id,table==='oral_audio'?'actor-a':null)
      assert.equal(objects.get(rows[0].object_key).length,rows[0].size)
    }
    const draft=db.prepare("SELECT * FROM exam_drafts WHERE user_id='actor-b' AND packet_id='p'").get()
    assert.equal(draft.revision,2)
    assert.equal(JSON.parse(draft.payload).answers[1],'A')
  } finally { db.close() }
}
exercise(false)
exercise(true)
console.log('PASS: empty and populated upgrades, transactional interruption, ledger replay, schema, ownership, archived attempts, two note histories, attachment references and drafts.')
