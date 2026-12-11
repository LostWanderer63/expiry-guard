const { Op } = require('sequelize');
const { Store, StoreMember, Invite, User, Notification } = require('../models');
const { newToken, hashToken } = require('../util/tokens');
const mail = require('../services/mail');
const HttpError = require('../util/httpError');

const INVITE_DAYS = 7;
const ROLES = ['manager', 'staff'];

async function list(req, res) {
  const [members, invites] = await Promise.all([
    StoreMember.findAll({
      where: { storeId: req.store.id },
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }],
      order: [['createdAt', 'ASC']],
    }),
    Invite.findAll({
      where: { storeId: req.store.id, expiresAt: { [Op.gt]: new Date() } },
      order: [['createdAt', 'DESC']],
    }),
  ]);

  res.json({
    members: members.map((m) => ({ userId: m.userId, name: m.user.name, email: m.user.email, role: m.role })),
    invites: invites.map((i) => ({ id: i.id, email: i.email, role: i.role, expiresAt: i.expiresAt })),
  });
}

async function invite(req, res) {
  const email = String(req.body.email || '').trim().toLowerCase();
  const role = req.body.role || 'staff';
  if (!email) throw new HttpError(400, 'Enter their email address.');
  if (!ROLES.includes(role)) throw new HttpError(400, 'Choose manager or staff.');

  const existingUser = await User.findOne({ where: { email } });
  if (existingUser) {
    const member = await StoreMember.findOne({ where: { storeId: req.store.id, userId: existingUser.id } });
    if (member) throw new HttpError(409, `${existingUser.name} is already on the team.`);
  }

  // inviting the same person again replaces the old link
  await Invite.destroy({ where: { storeId: req.store.id, email } });
  const { token, hash } = newToken();
  const created = await Invite.create({
    storeId: req.store.id,
    email,
    role,
    tokenHash: hash,
    expiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
  });

  const link = mail.appLink(`/invite?token=${token}`);
  const result = await mail.sendMail({
    to: email,
    subject: `${req.user.name} invited you to ${req.store.name} on ExpiryGuard`,
    text: `${req.user.name} added you to ${req.store.name} as ${role}.\n\nOpen this link to join. It works for ${INVITE_DAYS} days.\n\n${link}`,
  });

  // the link goes back to the owner too, so they can send it on WhatsApp if email isn't set up
  res.status(201).json({
    invite: { id: created.id, email, role, expiresAt: created.expiresAt },
    link,
    emailed: result.sent,
  });
}

async function cancelInvite(req, res) {
  await Invite.destroy({ where: { id: Number(req.params.inviteId), storeId: req.store.id } });
  res.status(204).end();
}

async function findMember(req) {
  const userId = Number(req.params.userId);
  const member = await StoreMember.findOne({ where: { storeId: req.store.id, userId } });
  if (!member) throw new HttpError(404, 'That person is not on the team.');
  if (member.role === 'owner') throw new HttpError(400, 'The owner can’t be changed or removed.');
  return member;
}

async function updateMember(req, res) {
  const member = await findMember(req);
  if (!ROLES.includes(req.body.role)) throw new HttpError(400, 'Choose manager or staff.');
  await member.update({ role: req.body.role });
  res.json({ userId: member.userId, role: member.role });
}

async function removeMember(req, res) {
  const member = await findMember(req);
  await Notification.destroy({ where: { storeId: req.store.id, userId: member.userId } });
  await member.destroy();
  res.status(204).end();
}

async function findInvite(token) {
  const invite = await Invite.findOne({
    where: { tokenHash: hashToken(token), expiresAt: { [Op.gt]: new Date() } },
    include: [{ model: Store, as: 'store' }],
  });
  if (!invite) throw new HttpError(404, 'This invite has expired or was already used. Ask the shop owner for a new one.');
  return invite;
}

// public: the invite page shows this before the person has signed in
async function showInvite(req, res) {
  const invite = await findInvite(req.params.token);
  const hasAccount = Boolean(await User.findOne({ where: { email: invite.email } }));
  res.json({ storeName: invite.store.name, email: invite.email, role: invite.role, hasAccount });
}

async function acceptInvite(req, res) {
  const invite = await findInvite(req.body.token);
  if (invite.email !== req.user.email) {
    throw new HttpError(403, `This invite was sent to ${invite.email}. Sign in with that email to accept it.`);
  }

  const existing = await StoreMember.findOne({ where: { storeId: invite.storeId, userId: req.user.id } });
  if (!existing) {
    await StoreMember.create({ storeId: invite.storeId, userId: req.user.id, role: invite.role });
  }
  await invite.destroy();
  res.json({ store: { ...invite.store.toJSON(), role: existing ? existing.role : invite.role } });
}

module.exports = { list, invite, cancelInvite, updateMember, removeMember, showInvite, acceptInvite };
