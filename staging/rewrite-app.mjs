// The only changes made to the app's own files in the staging copy: they take
// away every address through which it could reach the live club.
export const FAKE_URL='https://fake-club.invalid.supabase.co';

function replaceOnce(text,from,to){
 if(text.split(from).length!==2)throw Error(`Staging: expected exactly one "${from.slice(0,60)}". Update staging/rewrite-app.mjs.`);
 return text.replace(from,()=>to);
}
export const stagingConfig=()=>`// Staging copy: no such server exists. Requests are answered inside the browser.
export const SUPABASE_URL='${FAKE_URL}';
export const SUPABASE_PUBLISHABLE_KEY='staging-has-no-key';
`;
export function stagingIndex(html,release){
 const connect=/connect-src [^;]*;/.exec(html)?.[0]??'';
 html=replaceOnce(html,connect,"connect-src 'self';");
 html=replaceOnce(html,/<script type="module" src="\.\/bootstrap\.js[^>]*><\/script>/.exec(html)?.[0]??'\0',`<script type="module" src="./staging/entry.js?v=${release}"></script>`);
 html=replaceOnce(html,'</title>',' (test copy)</title>\n  <meta name="robots" content="noindex, nofollow" />\n  <link rel="stylesheet" href="./staging/staging.css?v='+release+'" />');
 return html;
}
export function stagingWhatsApp(source){
 source=replaceOnce(source,"WHATSAPP_WEB='https://web.whatsapp.com/'","WHATSAPP_WEB=new URL('../staging/whatsapp.html',import.meta.url).href");
 source=replaceOnce(source,"WHATSAPP_WEB+'send?phone='","WHATSAPP_WEB+'?phone='");
 return replaceOnce(source,"'https://wa.me/'+number+'?text='","WHATSAPP_WEB+'?phone='+number+'&text='");
}
// Stops the build if a published file still names a live service.
export function assertIsolated(name,text){
 const live=[/qonscbdbawmvhcdfcvlo/,/sb_publishable_/,/https?:\/\/wa\.me/,/matchpoint[\w.-]*\.(com|net|app)\b/i,/https:\/\/(?!fake-club\.invalid\.)[\w-]+\.supabase\.co/];
 const found=live.map(pattern=>pattern.exec(text)?.[0]).find(Boolean);
 if(found)throw Error(`Staging: ${name} still contains "${found}".`);
}
