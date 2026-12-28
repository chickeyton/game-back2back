'use strict';

const squadOf = id => profile.defensePlan?.findIndex(p => p.ids.includes(id)) ?? -1;
const squadPost = i => profile.defensePlan?.[i];
const selectedPost = () => squadPost(profile.activeSquad);
const squadName = () => callSigns[profile.activeSquad];

function chooseSquad(i) {
  if (!squadPost(i)?.ids.length) return createSquadPanel(i);
  profile.activeSquad = i;
  selected = team()[0].id;
  modal.close();
  save();
  depot('squad');
  $('work').scrollTop = 0;
}

function squadStrip() {
  const active = profile.activeSquad;
  const empty = callSigns.findIndex((_,i) => !squadPost(i).ids.length);
  const labels = callSigns.map((name,i) => {
    const ids = squadPost(i).ids;
    const content = ids?.length ? portrait(ids[0]) +
      '<span>' + name + '<small>' + people[ids[0]].name + ' · ' + ids.length + ' / 7</small></span>'
      : '<span>+ ' + name + '<small>Empty</small></span>';
    return `<button data-act="squad:pick:${i}" class="squadPick" aria-pressed="${active === i}" style="--unit:${unitColors[i] || 'var(--orange)'}">${content}</button>`;
  }).join('');
  return `<div class="squadStrip" role="group" aria-label="Choose squad for deployment">${labels}
    <div class="squadTools">${empty >= 0 ? btn('squad:create:' + empty,'+ Create squad','green') : ''}
    ${occupiedSquads() > 1 ? btn('squad:disband:' + active,'Disband squad','danger') : ''}</div></div>
    <p class="squadRule">${squadName()} leads. All squads deploy and follow you unless they’re guarding the bus.</p>`;
}

function createSquadPanel(i) {
  if (!callSigns[i] || squadPost(i)?.ids.length) return;
  const slots = callSigns.map((name,j) => btn('squad:create:' + j,name,i === j ? 'selected' : '',!!squadPost(j)?.ids.length)).join('');
  const choices = Object.values(profile.roster).filter(c => squadOf(c.id) < 0).map(c =>
    btn('squad:found:' + i + ':' + c.id,portrait(c.id) + '<span class="flex">' + people[c.id].name +
      '<small>' + leadership[c.id].name + '</small></span>Lead','listBtn')).join('');
  panel('Create squad',`<div class="actions">${slots}</div>
    <p>Choose a leader for ${callSigns[i]}. You can add followers in the squad editor.</p>
    ${choices || '<p>All survivors are assigned. Send a follower to reserve or disband a squad to free a leader.</p>'}
    ${!choices ? btn('close','Back to roster') : ''}`);
}

// Removing the leader promotes the next member without moving other followers.
function unassignMember(id) {
  const i = squadOf(id);
  if (i < 0) return;
  const post = squadPost(i);
  const squad = postFormation(post).filter(f => f.id !== id);
  if (squad.length) Object.assign(squad[0],{x:0,y:0});
  writeFormation(post,squad);
  if (!squad.length && profile.activeSquad === i)
    profile.activeSquad = profile.defensePlan.findIndex(p => p.ids.length);
}
function assignMember(id, target, promote = false) {
  const post = squadPost(target);
  if (target < 0) {
    if (planSize(profile.defensePlan) > 1) unassignMember(id);
    return;
  }
  if (!post || !crew(id)) return;
  const squad = postFormation(post);
  const index = post.ids.indexOf(id);
  if (index < 0) {
    if (squad.length >= maxSquad) return;
    unassignMember(id);
    addMember(squad,id);
  } else if (promote && index > 0) {
    squad[index].id = squad[0].id;
    squad[0].id = id;
  }
  writeFormation(post,squad);
  if (!selectedPost()?.ids.length) profile.activeSquad = target;
}

function squadAction(action, slot, id) {
  if (profile.run) return;
  const i = Number(slot);
  if (action === 'pick') return chooseSquad(i);
  if (!callSigns[i]) return;
  if (action === 'create') return createSquadPanel(i);
  if (action === 'found') {
    if (squadPost(i).ids.length || !crew(id) || squadOf(id) >= 0) return;
    writeFormation(squadPost(i),[{id,x:0,y:0}]);
    return chooseSquad(i);
  }
  const post = squadPost(i);
  if (occupiedSquads() <= 1 || !post?.ids.length || i !== profile.activeSquad) return;
  if (action === 'disband') {
    const names = post.ids.map(key => people[key].name).join(', ');
    return panel('Disband ' + callSigns[i] + '?',
      '<p>' + names + '</p><p>Everyone returns to reserve with their equipment and progress. This clears its formation and starting post for all missions.</p>' +
      '<div class="actions">' + btn('close','Cancel') + btn('squad:release:' + i,'Disband squad','danger') + '</div>');
  }
  if (action === 'release') {
    profile.defensePlan[i] = {...positions[i],ids:[],vacant:true};
    return chooseSquad(profile.defensePlan.findIndex(p => p.ids.length));
  }
  if (action === 'transfer' && id === selected && squadOf(id) !== i) {
    assignMember(id,i);
    modal.close();
    save();
    depot('squad');
  }
}

function editMembership(action) {
  const index = profile.activeSquad;
  const source = squadOf(selected);
  if (action === 'lead') assignMember(selected,index,true);
  else if (source === index) {
    if (team()[0].id !== selected) unassignMember(selected);
  } else if (source >= 0) {
    const previous = squadPost(source);
    const consequence = previous.ids.length === 1 ? 'This disbands ' + callSigns[source] + '.' :
      previous.ids[0] === selected ? people[previous.ids[1]].name + ' will lead ' + callSigns[source] + '.' : '';
    return panel('Transfer ' + people[selected].name + '?',
      '<p>Move from ' + callSigns[source] + ' to ' + callSigns[index] + '? ' + consequence + '</p>' +
      '<div class="actions">' + btn('close','Cancel') + btn('squad:transfer:' + index + ':' + selected,'Transfer','primary') + '</div>');
  } else assignMember(selected,index);
  save();
  depot('squad');
}
