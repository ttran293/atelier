import {after} from 'node:test'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

// Each test worker and its CLI subprocesses share only disposable framework state.
const home=mkdtempSync(join(tmpdir(),'atelier-test-state-'))
process.env.AGENTFLOW_HOME=home
after(()=>rmSync(home,{recursive:true,force:true,maxRetries:3}))
