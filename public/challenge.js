// challenge helper - not strictly necessary; included as example
function getParam(name){
  const u = new URL(location.href);
  return u.searchParams.get(name);
}
const t = getParam('t');
const short = location.pathname.split('/').pop();
if (t) {
  document.cookie = '__antibot=' + t + '; path=/; max-age=300';
  location.href = '/r/' + short;
}
