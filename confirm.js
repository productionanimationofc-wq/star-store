import {json,adminOK} from '../_lib.js';
export async function onRequestPost({request,env}){
 if(!await adminOK(request,env))return json({error:'Acesso negado.'},401);
 const {orderId}=await request.json();
 const order=await env.DB.prepare("SELECT id,items_json,status FROM orders WHERE id=?").bind(orderId).first();
 if(!order)return json({error:'Pedido não encontrado.'},404);
 if(order.status!=='pending')return json({error:'Este pedido já foi processado.'},409);
 const items=JSON.parse(order.items_json);
 // Trava o ticket para impedir dois cliques simultâneos na mesma compra.
 const claim=await env.DB.prepare("UPDATE orders SET status='processing' WHERE id=? AND status='pending'").bind(orderId).run();
 if(!claim.meta?.changes)return json({error:'Este pedido já está sendo processado.'},409);
 const changed=[];
 for(const item of items){
  const result=await env.DB.prepare('UPDATE products SET stock=stock-? WHERE id=? AND stock>=?').bind(item.quantity,item.productId,item.quantity).run();
  if(!result.meta?.changes){
   for(const done of changed)await env.DB.prepare('UPDATE products SET stock=stock+? WHERE id=?').bind(done.quantity,done.productId).run();
   await env.DB.prepare("UPDATE orders SET status='pending' WHERE id=? AND status='processing'").bind(orderId).run();
   return json({error:`Estoque insuficiente para ${item.name}. Nenhuma unidade deste pedido foi descontada.`},409);
  }
  changed.push(item);
 }
 await env.DB.prepare("UPDATE orders SET status='confirmed' WHERE id=? AND status='processing'").bind(orderId).run();
 return json({ok:true,message:'Compra confirmada e estoque atualizado.'});
}
