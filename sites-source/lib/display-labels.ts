type Connection = {setupReason:string; sourceDisplayName:string|null; roomName:string|null};
export function connectionMessage(value:Connection|null):string {
 if(!value) return 'Chatworkの連携状況を確認できません';
 switch(value.setupReason){
 case 'ReconnectRequired': return 'Chatworkの再接続が必要です';
 case 'PausedByOperator': return 'Chatwork送信を停止中です';
 case 'RoomVerificationRequired': return 'Chatworkの投稿確認待ち';
 case 'AccountNotConnected': return 'Chatworkが未接続です';
 case 'AccountConfirmationRequired': return 'Chatworkの送信元を確認してください';
 case 'RoomNotConfigured': return value.sourceDisplayName ? 'Chatwork連携済み・送信先が未設定' : 'Chatwork送信先を設定してください';
 case 'DeliveryPathUnavailable': return 'Chatwork連携済み・実務送信は準備中';
 default: return 'Chatworkの連携状況を確認してください';
 }
}
export function statusLabel(value:string):string {
 const labels:Record<string,string>={Draft:'下書き',Prepared:'送信準備済み',Completed:'完了'};
 return labels[value] || '状態を確認できません';
}
export function masterChangeStatusLabel(value:string):string {
 const labels:Record<string,string>={
  PendingNotification:'通知待ち',
  Notified:'通知済み',
  Editing:'編集中',
  Confirmed:'確認済み',
  Applied:'適用済み',
 };
 return labels[value] || '確認中';
}
export function verificationStatusLabel(value:string):string {
 const labels:Record<string,string>={
  DispatchPending:'送信待ち',
  Dispatched:'送信待ち',
  Posting:'送信中',
  Sent:'送信済み',
  Confirmed:'確認済み',
  Failed:'送信失敗',
  Unknown:'結果不明（要確認）',
  NotSent:'未送信',
 };
 return labels[value] || '確認中';
}
/** A connected sender does not need a setup callout; retain actionable failures. */
export function showConnectionNotice(value:Connection|null):boolean {
 if(!value) return true;
 if(value.setupReason==='ReconnectRequired'||value.setupReason==='PausedByOperator') return true;
 return !value.sourceDisplayName;
}
