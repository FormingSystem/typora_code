import "./build_terminal_assets.mjs";
import {build_visual_assets} from "./build_visual_assets.mjs";
import {build_source_symbol_assets} from "./build_source_symbol_assets.mjs";
import { build } from "esbuild";
import fs from "node:fs";
import { editor_plugins } from "./editor_bundle.cjs";

import { build_workspace_core } from "./build_workspace_core.mjs";
import { build_workspace_styles, static_workspace_css_plugin } from "./build_workspace_styles.mjs";
import path from "node:path";
import {check_xterm_patch} from "./check_xterm_patch.mjs";

check_xterm_patch();

// The retired first frame script cannot remain in the release directory.
fs.rmSync('dist/appearance_bootstrap.js',{force:true});
fs.mkdirSync('dist',{recursive:true});
fs.rmSync('dist/workspace_main.cjs',{force:true});
// Math previews now use the same KaTeX module as inline and display math.
fs.rmSync('dist/assets/visual/math.js',{force:true});
await build_workspace_core({outdir: path.resolve("dist")});
await build_workspace_styles({outdir: path.resolve("dist")});
await build_source_symbol_assets(path.resolve("dist"));
await build_visual_assets();
fs.mkdirSync("dist/licenses",{recursive:true});
fs.copyFileSync("vendor/vscode_themes/LICENSE.txt","dist/licenses/vscode_themes.txt");
fs.copyFileSync("vendor/vscode_languages/LICENSE.txt","dist/licenses/vscode_languages.txt");
fs.copyFileSync("vendor/vscode_languages/THIRD_PARTY_NOTICES.txt","dist/licenses/vscode_languages_notices.txt");
fs.copyFileSync("vendor/vscode_languages/LICENSE_cmake.txt","dist/licenses/vscode_cmake.txt");
fs.copyFileSync("vendor/vscode_languages/SOURCE.json","dist/licenses/vscode_languages_source.json");
fs.copyFileSync("vendor/fontawesome/LICENSE.txt","dist/licenses/fontawesome.txt");
fs.copyFileSync("vendor/vscode_brand/LICENSE.txt","dist/licenses/vscode_brand.txt");
fs.copyFileSync("vendor/vscode_brand/SOURCE.json","dist/licenses/vscode_brand_source.json");
fs.writeFileSync("dist/licenses/vscode_quick_open.txt",fs.readFileSync("vendor/vscode_quick_open/LICENSE.txt","utf8").replace(/\r\n?/gu,"\n"));
fs.copyFileSync("vendor/xterm/LICENSE","dist/licenses/xterm.txt");
fs.copyFileSync("vendor/xterm/SOURCE.json","dist/licenses/xterm_source.json");
// Announcements and background auxiliary programs are installed along with an asset list; ordinary users do not depend on the source code repository or global Node.
fs.mkdirSync("dist/assets/help",{recursive:true});
for(const name of ["user_guide.md","user_guide.en.md","visual_code_blocks.md","visual_code_blocks.en.md"])fs.writeFileSync("dist/assets/help/"+name,fs.readFileSync("../docs/"+name,"utf8").replace(/\r\n?/gu,"\n"));
fs.mkdirSync("dist/assets/help/assets",{recursive:true});
fs.copyFileSync("../docs/assets/visual_pipeline.svg","dist/assets/help/assets/visual_pipeline.svg");
const shell_metadata=JSON.parse(fs.readFileSync('native/windows_x64/build.json','utf8'));
const {createHash:shell_hash}=await import('node:crypto');
if(shell_hash('sha256').update(fs.readFileSync('../scripts/native/typora_shell.cpp','utf8').replace(/\r\n/gu,'\n')).digest('hex')!==shell_metadata.source_sha256)throw Error('Rebuild the Windows native shell adapter before packaging.');
fs.mkdirSync('dist/assets/shell_windows_x64',{recursive:true});
for(const name of ['typora_shell.dll','typora_shell_host.exe']){
  const data=fs.readFileSync(`native/windows_x64/${name}`);
  if(shell_hash('sha256').update(data).digest('hex')!==shell_metadata.files[name])throw Error('Native shell asset checksum mismatch: '+name);
  fs.writeFileSync(`dist/assets/shell_windows_x64/${name}`,data);
}
fs.copyFileSync('native/windows_x64/build.json','dist/assets/shell_windows_x64/build.json');
fs.writeFileSync('dist/assets/shell_windows_x64/appx_manifest.xml',fs.readFileSync('../scripts/native/appx_manifest.xml','utf8').replace(/\r\n/gu,'\n'));
const update_root="dist/assets/update";
fs.mkdirSync('dist/assets/preview',{recursive:true});
fs.writeFileSync('dist/assets/preview/workspace_preview_preload.cjs',fs.readFileSync('src/workspace_preview_preload.cjs','utf8').replace(/\r\n?/gu,'\n'));
fs.mkdirSync(update_root,{recursive:true});
const {release_info}=await import("../src/workspace_update_service.cjs");
const release_source=fs.readFileSync("release.json","utf8").replace(/\r\n?/gu,"\n");
release_info(JSON.parse(release_source));
fs.writeFileSync(`${update_root}/release.json`,release_source);
fs.writeFileSync(`${update_root}/runtime.json`,JSON.stringify({node_version:JSON.parse(fs.readFileSync("node_runtime.json","utf8")).version})+"\n");
for(const name of ["workspace_update_service.cjs","workspace_update_archive.ps1"])fs.writeFileSync(`${update_root}/${name}`,fs.readFileSync(`src/${name}`,"utf8").replace(/\r\n?/gu,"\n"));
await build({entryPoints:['src/workspace_network.cjs'],outfile:`${update_root}/workspace_network.cjs`,bundle:true,external:['./workspace_service_i18n.cjs'],platform:'node',format:'cjs',target:'node18'});
for(const name of ['http-proxy-agent','https-proxy-agent','agent-base','debug','ms','proxy-from-env']){const directory=`node_modules/${name}`;const license=fs.readdirSync(directory).find(file=>/^licen[cs]e/i.test(file));if(!license)throw Error('Missing network dependency license: '+name);fs.copyFileSync(`${directory}/${license}`,`dist/licenses/${name}.txt`);}
fs.mkdirSync('dist/assets/plugins',{recursive:true});
fs.writeFileSync('dist/assets/plugins/community_plugin_service.cjs',fs.readFileSync('src/community_plugin_service.cjs','utf8').replace(/\r\n?/gu,'\n'));
await build({entryPoints:['src/language_environment_service.cjs'],outfile:'dist/assets/plugins/language_environment_service.cjs',bundle:true,external:['./workspace_service_i18n.cjs'],platform:'node',format:'cjs',target:'node18'});
await build({entryPoints:['src/language_support_registry.cjs'],outfile:'dist/assets/plugins/language_support_registry.cjs',bundle:true,external:['./workspace_service_i18n.cjs'],platform:'node',format:'cjs',target:'node18'});
for(const name of ['tar','chownr','minipass','minizlib','yallist','@isaacs/fs-minipass']){const directory=`node_modules/${name}`;const license=fs.readdirSync(directory).find(file=>/^licen[cs]e/i.test(file));if(!license)throw Error('Missing archive dependency license: '+name);fs.copyFileSync(`${directory}/${license}`,`dist/licenses/${name.replace(/^@/,'').replaceAll('/','_')}.txt`);}
fs.mkdirSync('dist/assets/remote',{recursive:true});
for(const name of ['remote_ssh_service.cjs','remote_ssh_askpass.mjs','remote_ssh_agent.py','remote_ssh_credentials.cjs','remote_ssh_wincred.ps1','remote_ssh_auth.cjs','remote_ssh_connections.cjs'])fs.writeFileSync('dist/assets/remote/'+name,fs.readFileSync('src/'+name,'utf8').replace(/\r\n?/gu,'\n'));
for(const directory of ['update','plugins','remote'])for(const name of ['workspace_service_i18n.cjs','workspace_service_messages.json'])fs.writeFileSync(`dist/assets/${directory}/${name}`,fs.readFileSync(`src/${name}`,'utf8').replace(/\r\n?/gu,'\n'));

const bundle_result=await build({
  entryPoints: ["src/workspace_entry.ts"],
  bundle: true,
  plugins: [static_workspace_css_plugin(), ...editor_plugins()],
  format: "iife",
  platform: "browser",
  target: ["chrome120"],
  // Retain the blank values in the upstream strings, while avoiding the generation of files with trailing spaces.
  supported: { "template-literal": false },
  outfile: "dist/workbench.js",
  write: false,
  legalComments: "inline",
  banner: { js: "/*! Marked 14.0.0 (MIT)\n" + fs.readFileSync("node_modules/marked/LICENSE.md", "utf8") + "\n*/\n" + "/*! DOMPurify 3.4.17 (Apache-2.0 or MPL-2.0)\n" + fs.readFileSync("node_modules/dompurify/LICENSE", "utf8") + "\n*/\n" + "/*! Monaco Editor 0.56.0 (MIT)\n" + fs.readFileSync("node_modules/monaco-editor/LICENSE", "utf8") + "\n*/\n" + "/*! xterm.js 6.0.0, FitAddon 0.11.0, SearchAddon 0.16.0 (MIT)\n" + fs.readFileSync("node_modules/@xterm/xterm/LICENSE", "utf8") + "\n*/\n" + "/*! gemoji 4.1.0 Unicode data\n" + fs.readFileSync("vendor/gemoji/LICENSE", "utf8") + "\n*/\n" + "/*! Microsoft VS Code Codicons - https://github.com/microsoft/vscode-codicons\nCommit 1c47ab36a4bb845c437866405c2fa67b8ca0fe36; graphics licensed CC BY 4.0, code MIT.\nOriginal SVG paths preserved; display dimensions and fill inherit the current interface theme.\nhttps://creativecommons.org/licenses/by/4.0/\n" + fs.readFileSync("vendor/codicons/LICENSE_CODE", "utf8") + "\n*/" },
  loader: {
    ".css": "text",
    ".wasm": "binary"
  },
  logLevel: "info"
});

// The upstream license may come from the CRLF working tree; keep consistent with the eol=lf of the repository, ensuring that the installation summary is the same before and after submission.
const bundle_path = "dist/workbench.js";
// Unify the line breaks in memory and release them all at once to avoid newly generated files being truncated again when mapped.
const bundle_output=bundle_result.outputFiles.find(file=>file.path===path.resolve(bundle_path));
if(!bundle_output)throw Error('Missing workbench bundle');
const bundle_temporary=`${bundle_path}.${process.pid}.tmp`;
try{
  const deferred_bundle = "(()=>{const load=()=>{\n" + bundle_output.text + "\n};const ready=globalThis[Symbol.for('typora-code:workspace')]?.ready;if(ready)void ready.then(load).catch(error=>console.error('[Typora Code initialization]',error));else load();})();\n";
  fs.writeFileSync(bundle_temporary,deferred_bundle.replace(/\r\n?/gu,"\n"),{flag:'wx'});
  fs.renameSync(bundle_temporary,bundle_path);
}finally{fs.rmSync(bundle_temporary,{force:true});}
// Deployment only uses the persistent assets in the list; the terminal has independent native packages and digests.
const { createHash } = await import("node:crypto");
const workspace_assets = ["workspace_core.js", "workspace_core.css", "workspace.css", "workbench.js"];
function collect_assets(directory) {
  if (!fs.existsSync(`dist/${directory}`)) return;
  for (const item of fs.readdirSync(`dist/${directory}`, {withFileTypes:true})) {
    const relative = `${directory}/${item.name}`;
    if (item.isDirectory()) collect_assets(relative);
    else if (item.isFile()) workspace_assets.push(relative);
  }
}
for (const directory of ["assets", "locales", "licenses"]) collect_assets(directory);
const checksums = workspace_assets.sort().map((asset) => `${createHash("sha256").update(fs.readFileSync(`dist/${asset}`)).digest("hex")}  ${asset}`);
fs.writeFileSync("dist/SHA256SUMS", checksums.join("\n") + "\n");
