const express = require("express");
const app = express();
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");

app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

// MEMORY PENYIMPANAN DATA ROOM (Sementara di RAM)
// Struktur: 
// rooms[roomId] = { 
//    password: "abc", 
//    fen: "rnbqk...", 
//    players: { w: "socketId", b: "socketId" } 
// }
const rooms = {};

io.on("connection", (socket) => {
  console.log(`User Connected: ${socket.id}`);

  socket.on("join_room", (data) => {
    const { roomId, username, password } = data;
    const room = rooms[roomId];

    // SKENARIO 1: Room Belum Ada (Buat Baru)
    if (!room) {
      rooms[roomId] = {
        password: password,
        fen: "start", // Posisi awal catur
        players: { w: null, b: null }, // Slot pemain
      };
      console.log(`Room [${roomId}] dibuat oleh ${username}`);
    } 
    // SKENARIO 2: Room Ada, Cek Password
    else {
      if (room.password !== password) {
        socket.emit("error_message", "Password Salah!");
        return;
      }
    }

    // LOGIKA PENENTUAN ROLE (White/Black)
    // Cek slot mana yang kosong di room ini
    const currentRoom = rooms[roomId];
    let assignedRole = null;

    if (!currentRoom.players.w) {
      currentRoom.players.w = socket.id;
      assignedRole = "w";
    } else if (!currentRoom.players.b) {
      currentRoom.players.b = socket.id;
      assignedRole = "b";
    } else {
      // Jika penuh, jadi penonton (opsional) atau tolak
      socket.emit("error_message", "Room Penuh!");
      return;
    }

    // PROSES JOIN
    socket.join(roomId);
    
    // 1. Beritahu Role dia
    socket.emit("player_role", assignedRole);
    
    // 2. Kirim State Papan TERAKHIR (Penting untuk Refresh)
    socket.emit("load_board_state", currentRoom.fen);

    // 3. Jika kedua slot terisi, mulai game
    if (currentRoom.players.w && currentRoom.players.b) {
      io.to(roomId).emit("game_start", true);
    }
  });

  socket.on("send_move", (data) => {
    const { roomId, move, fen } = data; // Kita terima FEN baru dari client
    
    // Update state di server memory
    if (rooms[roomId]) {
      rooms[roomId].fen = fen; // Simpan posisi terbaru
      
      // Broadcast ke lawan
      socket.to(roomId).emit("receive_move", move);
    }
  });
  // LIVE CHAT
  socket.on("send_message", (data) => {
    // data = { roomId, username, message, time }
    
    // Broadcast pesan ke orang lain di room yang sama
    socket.to(data.roomId).emit("receive_message", data);
  });
  // Saat user disconnect (Refresh = Disconnect sebentar lalu Connect lagi)
  socket.on("disconnect", () => {
    // Cari user ini ada di room mana
    for (const roomId in rooms) {
      const room = rooms[roomId];
      if (room.players.w === socket.id) {
        room.players.w = null; // Kosongkan slot Putih
        console.log(`Player White left room ${roomId}`);
      } else if (room.players.b === socket.id) {
        room.players.b = null; // Kosongkan slot Hitam
        console.log(`Player Black left room ${roomId}`);
      }
    }
  });
});
const PORT = process.env.PORT || 3001;

server.listen(PORT, () => {
  console.log(`SERVER RUNNING ON PORT ${PORT}`);
});