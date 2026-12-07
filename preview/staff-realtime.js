export {syncStatusInfo} from './realtime-auth.js';
export function createStaffRealtime(){return {tick(){},resume(){},stop(){},connected:()=>false,status:()=> 'DISCONNECTED'}}
