// Shows the message WhatsApp would have received. Sends nothing.
const params=new URLSearchParams(location.search);
const message=document.getElementById('message');
if(params.get('text')){
 message.textContent=params.get('text');
 message.hidden=false;
 document.getElementById('to').textContent=`To the sample number +${params.get('phone')}`;
}
