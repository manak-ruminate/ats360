const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { env } = require('./env');

let io = null;
let profileFetcher = null;

const extractToken = socket => {
  const raw =
    socket.handshake.auth?.token ||
    socket.handshake.headers?.authorization ||
    socket.handshake.query?.token ||
    '';
  const trimmed = String(raw).trim();
  return trimmed.startsWith('Bearer ') ? trimmed.slice(7).trim() : trimmed;
};

const roomSize = room => io?.sockets?.adapter?.rooms?.get(room)?.size || 0;

const initSocket = (httpServer, { getNotifications, getUserProfile, sendNotification } = {}) => {
  profileFetcher = typeof getUserProfile === 'function' ? getUserProfile : null;
  io = new Server(httpServer, {
    cors: {
      origin: env.corsOrigin || '*',
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const token = extractToken(socket);
    if (!token) {
      return next(new Error('Unauthorized: No token provided'));
    }
    try {
      const decoded = jwt.verify(token, env.jwt.secret);
      socket.user = decoded;
      return next();
    } catch {
      return next(new Error('Unauthorized: Invalid or expired token'));
    }
  });

  io.on('connection', async socket => {
    const userId = socket.user?.id;
    const role = socket.user?.role ? String(socket.user.role).toLowerCase() : null;

    if (userId) socket.join(`user:${userId}`);
    if (role) socket.join(`role:${role}`);

    const sendSync = async ack => {
      if (!getNotifications || !userId) return;
      try {
        const snapshot = await getNotifications(userId, {});
        socket.emit('notifications:sync', snapshot);
        if (typeof ack === 'function') ack({ success: true, ...snapshot });
      } catch (err) {
        if (typeof ack === 'function') ack({ success: false, message: err.message });
      }
    };

    const sendProfile = async (payloadOrAck, maybeAck) => {
      const ack = typeof payloadOrAck === 'function' ? payloadOrAck : maybeAck;
      const payload = payloadOrAck && typeof payloadOrAck === 'object' ? payloadOrAck : {};
      if (!getUserProfile || !userId) return;
      try {
        const isAdmin =
          String(socket.user?.role || '').toLowerCase() === 'admin' ||
          Number(socket.user?.role_id) === 1;
        const requestedId =
          isAdmin && (payload?.user_id ?? payload?.id) !== undefined
            ? Number(payload?.user_id ?? payload?.id)
            : Number(userId);

        if (!Number.isInteger(requestedId) || requestedId <= 0) {
          if (typeof ack === 'function') {
            ack({ success: false, message: 'Valid user_id is required' });
          }
          return;
        }

        const data = await getUserProfile(requestedId);

        const envelope = { success: true, data };
        socket.emit('candidate:profile', envelope);
        if (typeof ack === 'function') ack(envelope);
      } catch (err) {
        if (typeof ack === 'function') ack({ success: false, message: err.message });
      }
    };

    const handleSendNotification = async (payloadOrAck, maybeAck) => {
      const ack = typeof payloadOrAck === 'function' ? payloadOrAck : maybeAck;
      const payload = payloadOrAck && typeof payloadOrAck === 'object' ? payloadOrAck : {};
      if (!sendNotification || !userId) return;

      const isAdmin =
        String(socket.user?.role || '').toLowerCase() === 'admin' ||
        Number(socket.user?.role_id) === 1;
      if (!isAdmin) {
        if (typeof ack === 'function') {
          ack({ success: false, message: 'Forbidden: Admin access required' });
        }
        return;
      }

      try {
        const result = await sendNotification(payload);
        const envelope = { success: true, ...result };
        if (typeof ack === 'function') ack(envelope);
      } catch (err) {
        if (typeof ack === 'function') ack({ success: false, message: err.message });
      }
    };

    await sendSync();
    await sendProfile();
    socket.on('notifications:refresh', ack => sendSync(ack));
    socket.on('notification:send', handleSendNotification);
    socket.on('notifications:send', handleSendNotification);
    socket.on('send:notification', handleSendNotification);
    socket.on('candidate:profile', sendProfile);
    socket.on('candidate:profile:refresh', sendProfile);
  });

  return io;
};

const getIO = () => io;

const emitToUser = (userId, event, payload) => {
  if (!io || !userId) return 0;
  const room = `user:${Number(userId)}`;
  io.to(room).emit(event, payload);
  return roomSize(room);
};

const emitToRole = (role, event, payload) => {
  if (!io || !role) return 0;
  const room = `role:${String(role).trim().toLowerCase()}`;
  io.to(room).emit(event, payload);
  return roomSize(room);
};

const emitToAll = (event, payload) => {
  if (!io) return 0;
  io.emit(event, payload);
  return io.sockets.sockets.size;
};

const syncUserNotifications = async (userId, getNotifications) => {
  if (!io || !userId || !getNotifications) return;
  const room = `user:${Number(userId)}`;
  if (!roomSize(room)) return;
  try {
    const snapshot = await getNotifications(Number(userId), {});
    io.to(room).emit('notifications:sync', snapshot);
  } catch (err) {
    console.error('Socket notification sync error:', err.message);
  }
};

const notifyUsers = ({ userIds = [], role = null, broadcast = false, notification, getNotifications = null }) => {
  if (!io || !notification) return { delivered_sockets: 0 };

  let delivered = 0;
  const uniqueIds = [...new Set(userIds.map(Number).filter(id => Number.isInteger(id) && id > 0))];

  if (broadcast) {
    delivered = emitToAll('notification', notification);
  } else {
    uniqueIds.forEach(uid => {
      delivered += emitToUser(uid, 'notification', notification);
    });
    if (role) {
      delivered += emitToRole(role, 'notification', notification);
    }
  }

  if (getNotifications) {
    uniqueIds.forEach(uid => {
      syncUserNotifications(uid, getNotifications);
    });
  }

  return { delivered_sockets: delivered };
};

const emitCandidateProfile = (userIds = [], data) => {
  if (!io || !data) return { delivered_sockets: 0 };
  const uniqueIds = [...new Set(userIds.map(Number).filter(id => Number.isInteger(id) && id > 0))];
  let delivered = 0;
  const envelope = { success: true, data };
  uniqueIds.forEach(uid => {
    delivered += emitToUser(uid, 'candidate:profile', envelope);
    emitToUser(uid, 'candidate:profile:refresh', envelope);
  });
  return { delivered_sockets: delivered };
};

const connectedRoomUserIds = () => {
  if (!io) return [];
  const ids = [];
  for (const roomName of io.sockets.adapter.rooms.keys()) {
    if (typeof roomName === 'string' && roomName.startsWith('user:')) {
      const uid = Number(roomName.slice(5));
      if (Number.isInteger(uid) && uid > 0) ids.push(uid);
    }
  }
  return ids;
};

const emitUserProfileRefresh = async (targetUsers = [], { excludeUserIds = [] } = {}) => {
  if (!io || !profileFetcher) return { delivered_sockets: 0 };
  const excluded = new Set(excludeUserIds.map(Number).filter(n => Number.isInteger(n) && n > 0));
  const rawIds = targetUsers === 'ALL' ? connectedRoomUserIds() : targetUsers;
  const uniqueIds = [...new Set((rawIds || []).map(Number).filter(id => Number.isInteger(id) && id > 0 && !excluded.has(id)))];

  let delivered = 0;
  for (const uid of uniqueIds) {
    if (!roomSize(`user:${uid}`)) continue;
    try {
      const data = await profileFetcher(uid);
      if (data) {
        const envelope = { success: true, data };
        delivered += emitToUser(uid, 'candidate:profile', envelope);
        emitToUser(uid, 'candidate:profile:refresh', envelope);
      }
    } catch (err) {
      console.error(`Socket profile refresh error for user ${uid}:`, err.message);
    }
  }
  return { delivered_sockets: delivered };
};

module.exports = {
  initSocket,
  getIO,
  emitToUser,
  emitToRole,
  emitToAll,
  syncUserNotifications,
  notifyUsers,
  emitCandidateProfile,
  emitUserProfileRefresh,
};
