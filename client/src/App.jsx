import { useState, useEffect, useRef } from "react";
import io from "socket.io-client";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";

// --- ICONS (SVG) ---
const UserIcon = () => (<svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>);
const RoomIcon = () => (<svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>);
const LockIcon = () => (<svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>);
const SendIcon = () => (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" /></svg>);

const socket = io.connect("http://localhost:3001");

function App() {
  const [game, setGame] = useState(new Chess());
  const [username, setUsername] = useState("");
  const [roomId, setRoomId] = useState("");
  const [password, setPassword] = useState("");
  const [isInGame, setIsInGame] = useState(false);
  const [playerRole, setPlayerRole] = useState(null);
  const [status, setStatus] = useState("Menunggu Server...");
  const [optionSquares, setOptionSquares] = useState({});
  
  // Chat State
  const [currentMessage, setCurrentMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  useEffect(() => scrollToBottom(), [messages]);

  useEffect(() => {
    const savedRoom = sessionStorage.getItem("chess_room");
    const savedName = sessionStorage.getItem("chess_name");
    const savedPass = sessionStorage.getItem("chess_pass");

    if (savedRoom && savedName && savedPass) {
      setRoomId(savedRoom);
      setUsername(savedName);
      setPassword(savedPass);
      socket.emit("join_room", { roomId: savedRoom, username: savedName, password: savedPass });
    }

    socket.on("player_role", (role) => {
      setIsInGame(true);
      setPlayerRole(role);
      setStatus(`Anda bermain sebagai ${role === 'w' ? "PUTIH" : "HITAM"}`);
      if(roomId && username && password) {
          sessionStorage.setItem("chess_room", roomId);
          sessionStorage.setItem("chess_name", username);
          sessionStorage.setItem("chess_pass", password);
      }
    });

    socket.on("load_board_state", (fen) => setGame(fen !== "start" ? new Chess(fen) : new Chess()));
    socket.on("receive_move", (moveData) => {
      setGame((prev) => { const copy = new Chess(prev.fen()); copy.move(moveData); return copy; });
    });
    socket.on("receive_message", (data) => setMessages((list) => [...list, data]));
    socket.on("error_message", (msg) => { alert(msg); setIsInGame(false); sessionStorage.clear(); });
    socket.on("room_full", () => { alert("Room Penuh!"); setIsInGame(false); sessionStorage.clear(); });

    return () => {
      socket.off("player_role"); socket.off("load_board_state"); socket.off("receive_move");
      socket.off("receive_message"); socket.off("error_message"); socket.off("room_full");
    };
  }, [roomId, username, password]);

  const handleLogin = () => {
    if (roomId && username && password) socket.emit("join_room", { roomId, username, password });
    else alert("Mohon isi semua data!");
  };

  const handleLogout = () => { sessionStorage.clear(); window.location.reload(); };

  const sendMessage = async () => {
    if (currentMessage !== "") {
      const msgData = { roomId, author: username, message: currentMessage, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) };
      await socket.emit("send_message", msgData);
      setMessages((list) => [...list, msgData]);
      setCurrentMessage("");
    }
  };

  function getMoveOptions(square) {
    if (playerRole && game.turn() !== playerRole) return;
    const moves = game.moves({ square, verbose: true });
    if (moves.length === 0) { setOptionSquares({}); return; }
    
    const newSquares = {};
    moves.map((move) => {
      newSquares[move.to] = {
        background: game.get(move.to) && game.get(move.to).color !== game.turn()
            ? "radial-gradient(circle, rgba(239, 68, 68, 0.6) 85%, transparent 85%)" // Red for capture
            : "radial-gradient(circle, rgba(52, 211, 153, 0.6) 25%, transparent 25%)", // Green for move
        borderRadius: "50%",
      };
      return move;
    });
    newSquares[square] = { background: "rgba(255, 255, 0, 0.3)" };
    setOptionSquares(newSquares);
  }

  function onPieceDragBegin(piece, sourceSquare) { getMoveOptions(sourceSquare); }
  function onDrop(source, target) {
    if (playerRole && game.turn() !== playerRole) return false;
    const copy = new Chess(game.fen());
    const move = copy.move({ from: source, to: target, promotion: "q" });
    setOptionSquares({});
    if (!move) return false;
    setGame(copy);
    socket.emit("send_move", { roomId, move: { from: source, to: target, promotion: "q" }, fen: copy.fen() });
    return true;
  }

  const isCheck = game.in_check();
  const isCheckmate = game.in_checkmate();

  return (
    // MAIN BACKGROUND: Modern Dark Gradient
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-[#0B1120] to-black text-white font-sans selection:bg-emerald-500 selection:text-white">
      
      {/* HEADER OVERLAY */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none z-0">
          <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] bg-emerald-500/10 rounded-full blur-[100px]" />
          <div className="absolute bottom-[-10%] right-[-10%] w-[500px] h-[500px] bg-blue-500/10 rounded-full blur-[100px]" />
      </div>

      <div className="relative z-10 min-h-screen flex flex-col items-center justify-center p-4">
        
        {/* LOGO HEADER */}
        <h1 className="text-5xl font-extrabold mb-8 text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-cyan-400 drop-shadow-[0_0_15px_rgba(16,185,129,0.5)] tracking-tighter">
          CHESS <span className="font-light text-white">PRO</span>
        </h1>

        {!isInGame ? (
          // --- MODERN LOGIN CARD ---
          <div className="w-full max-w-md bg-white/5 backdrop-blur-xl border border-white/10 p-8 rounded-3xl shadow-[0_0_50px_-12px_rgba(0,0,0,0.5)] transform transition-all hover:scale-[1.01]">
            <h2 className="text-2xl font-bold text-center mb-6 text-gray-200">Bergabung ke Arena</h2>
            
            <div className="space-y-4">
              <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none"><UserIcon /></div>
                <input 
                    className="w-full pl-10 pr-4 py-3 bg-black/40 border border-white/10 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none text-white placeholder-gray-500 transition-all" 
                    placeholder="Username Anda"
                    onChange={(e) => setUsername(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none"><RoomIcon /></div>
                    <input 
                        className="w-full pl-10 pr-4 py-3 bg-black/40 border border-white/10 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none text-white placeholder-gray-500 transition-all" 
                        placeholder="Nama Room"
                        onChange={(e) => setRoomId(e.target.value)}
                    />
                </div>
                <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none"><LockIcon /></div>
                    <input 
                        type="password"
                        className="w-full pl-10 pr-4 py-3 bg-black/40 border border-white/10 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none text-white placeholder-gray-500 transition-all" 
                        placeholder="Password"
                        onChange={(e) => setPassword(e.target.value)}
                    />
                </div>
              </div>

              <button 
                onClick={handleLogin} 
                className="w-full bg-gradient-to-r from-emerald-500 to-cyan-600 hover:from-emerald-400 hover:to-cyan-500 text-white font-bold py-3.5 rounded-xl shadow-lg shadow-emerald-500/20 hover:shadow-emerald-500/40 transition-all transform hover:-translate-y-0.5 active:translate-y-0"
              >
                MULAI PERMAINAN
              </button>
            </div>
            <p className="mt-6 text-center text-xs text-gray-500">Secure Real-time Connection • Socket.IO</p>
          </div>
        ) : (
          // --- GAME LAYOUT ---
          <div className="flex flex-col xl:flex-row gap-6 w-full max-w-7xl items-start animate-fade-in-up">
            
            {/* LEFT PANEL: BOARD */}
            <div className="flex-1 w-full flex flex-col items-center">
                
                {/* Status Bar */}
                <div className={`w-full max-w-[600px] flex justify-between items-center mb-4 px-6 py-4 rounded-2xl border backdrop-blur-md shadow-lg transition-all duration-300
                    ${isCheck 
                        ? "bg-red-500/10 border-red-500/50 shadow-red-500/20" 
                        : "bg-white/5 border-white/10 shadow-black/20"
                    }`}>
                    <div className="flex items-center gap-3">
                        <div className={`w-3 h-3 rounded-full animate-pulse ${playerRole === 'w' ? 'bg-white' : 'bg-black border border-white'}`}></div>
                        <div>
                            <p className="text-xs text-gray-400 font-bold uppercase tracking-wider">Player</p>
                            <p className="font-bold text-lg leading-none">{username}</p>
                        </div>
                    </div>
                    <div className="text-right">
                        <p className="text-xs text-gray-400 font-bold uppercase tracking-wider">Status Game</p>
                        {isCheckmate ? (
                            <p className="text-red-500 font-black animate-pulse text-lg">SKAK MAT!</p>
                        ) : isCheck ? (
                            <p className="text-red-400 font-bold animate-pulse">⚠️ RAJA TERANCAM</p>
                        ) : (
                            <p className="text-emerald-400 font-semibold">{status}</p>
                        )}
                    </div>
                </div>

                {/* THE BOARD */}
                <div className={`relative w-full max-w-[600px] aspect-square rounded-xl overflow-hidden shadow-2xl transition-all duration-500 group
                    ${isCheck ? "ring-4 ring-red-500 shadow-[0_0_50px_rgba(239,68,68,0.4)]" : "ring-1 ring-white/20 shadow-[0_0_40px_-10px_rgba(0,0,0,0.7)]"}`}>
                    
                    {/* Glow Effect behind board */}
                    <div className="absolute -inset-1 bg-gradient-to-r from-emerald-500 to-cyan-500 rounded-xl blur opacity-20 group-hover:opacity-40 transition duration-1000"></div>

                    <div className="relative rounded-lg overflow-hidden h-full w-full">
                        <Chessboard 
                            position={game.fen()} 
                            onPieceDrop={onDrop}
                            onPieceDragBegin={onPieceDragBegin}
                            boardOrientation={playerRole === 'w' ? 'white' : 'black'}
                            customSquareStyles={optionSquares}
                            // Custom Dark Theme Colors
                            customDarkSquareStyle={{ backgroundColor: "#1e293b" }} // slate-800
                            customLightSquareStyle={{ backgroundColor: "#64748b" }} // slate-500
                            animationDuration={300}
                        />
                    </div>
                </div>

                <div className="w-full max-w-[600px] flex justify-between items-center mt-4 px-2">
                     <div className="text-xs text-gray-500 font-mono">Room ID: <span className="text-gray-300">{roomId}</span></div>
                     <button onClick={handleLogout} className="text-red-400 hover:text-red-300 text-sm font-semibold transition-colors">
                        Keluar
                     </button>
                </div>
            </div>

            {/* RIGHT PANEL: CHAT */}
            <div className="w-full xl:w-[400px] h-[500px] xl:h-[680px] flex flex-col bg-black/20 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl overflow-hidden">
                {/* Chat Header */}
                <div className="p-4 bg-white/5 border-b border-white/5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></div>
                        <h3 className="font-bold text-gray-200">Live Chat</h3>
                    </div>
                    <span className="text-[10px] bg-white/10 px-2 py-1 rounded text-gray-400">Realtime</span>
                </div>

                {/* Chat Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
                    {messages.length === 0 && (
                        <div className="text-center text-gray-600 text-sm mt-10 italic">
                            Belum ada pesan. Sapa lawanmu!
                        </div>
                    )}
                    {messages.map((msg, idx) => {
                        const isMe = msg.author === username;
                        return (
                            <div key={idx} className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}>
                                <div className={`max-w-[85%] px-4 py-2 rounded-2xl text-sm shadow-md backdrop-blur-sm
                                    ${isMe 
                                        ? "bg-gradient-to-r from-emerald-600 to-emerald-700 text-white rounded-br-none border border-emerald-500/30" 
                                        : "bg-slate-700/80 text-gray-100 rounded-bl-none border border-white/5"
                                    }`}>
                                    {!isMe && <p className="text-[10px] text-emerald-400 font-bold mb-0.5">{msg.author}</p>}
                                    <p className="leading-relaxed">{msg.message}</p>
                                </div>
                                <span className="text-[10px] text-gray-500 mt-1 px-1">{msg.time}</span>
                            </div>
                        )
                    })}
                    <div ref={messagesEndRef} />
                </div>

                {/* Chat Input */}
                <div className="p-4 bg-white/5 border-t border-white/5">
                    <div className="flex gap-2 relative">
                        <input 
                            type="text"
                            value={currentMessage}
                            onChange={(e) => setCurrentMessage(e.target.value)}
                            onKeyPress={(e) => e.key === "Enter" && sendMessage()}
                            placeholder="Ketik pesan..."
                            className="w-full bg-black/40 border border-white/10 rounded-xl pl-4 pr-12 py-3 text-sm focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none text-white placeholder-gray-500"
                        />
                        <button 
                            onClick={sendMessage}
                            className="absolute right-2 top-1.5 p-1.5 bg-emerald-500 hover:bg-emerald-400 text-white rounded-lg transition-colors shadow-lg"
                        >
                            <SendIcon />
                        </button>
                    </div>
                </div>
            </div>

          </div>
        )}
      </div>
    </div>
  );
}

export default App;