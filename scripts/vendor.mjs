// Copy a reviewed SDK snapshot. Private consumers build without cross-repo credentials.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'

const {positionals, values} = parseArgs({options:{check:{type:'boolean'},dev:{type:'boolean'}},allowPositionals:true})
if (positionals.length !== 1) throw new Error('Specify a destination directory')
const root = fileURLToPath(new URL('../',import.meta.url))
const git = (...args) => execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim()
const destination = resolve(positionals[0])
const files = ['index.mjs','extension.mjs','kms.mjs','provider.mjs','index.d.ts','LICENSE']
const hashes = {}
const revision = values.dev ? 'development' : git('rev-parse','HEAD')
if (!values.dev && git('status','--porcelain','--',...files)) throw new Error('Commit SDK changes before vendoring')
if (!values.check) await mkdir(destination,{recursive:true})
async function put(name,content) {
  const path = resolve(destination,name)
  if (!values.check) await writeFile(path,content)
  else if ((await readFile(path,'utf8')).replaceAll('\r\n','\n') !== content) throw new Error('Unexpected copy of '+name)
}
for (const file of files) {
  const content = (await readFile(resolve(root,file),'utf8')).replaceAll('\r\n','\n')
  hashes[file] = createHash('sha256').update(content).digest('hex')
  await put(file,content)
}
await put('source.json', JSON.stringify({repository:'DeWebProtocol/malt-app-sdk',revision,sha256:hashes},null,2)+'\n')
