import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { db, collection, query, where, onSnapshot, updateDoc, doc } from '../firebase';
import { useAuth } from './AuthContext';
import { motion, AnimatePresence } from 'motion/react';
import { MapPin, Navigation, Package, CheckCircle2, XCircle, Info } from 'lucide-react';

// Fix for default marker icons in Leaflet with React
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

const DefaultIcon = L.icon({
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

L.Marker.prototype.options.icon = DefaultIcon;

// Custom icon for driver location
const driverIcon = L.divIcon({
  html: `<div class="relative flex items-center justify-center">
          <div class="absolute w-8 h-8 bg-blue-500/30 rounded-full animate-ping"></div>
          <div class="relative w-4 h-4 bg-blue-600 border-2 border-white rounded-full shadow-lg"></div>
        </div>`,
  className: '',
  iconSize: [32, 32],
  iconAnchor: [16, 16]
});

// Helper component to center map on user location
function RecenterMap({ position }: { position: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    if (position) {
      map.setView(position, 14);
    }
  }, [position, map]);
  return null;
}

function RecenterButton({ position }: { position: [number, number] | null }) {
  const map = useMap();
  return (
    <button 
      onClick={() => position && map.flyTo(position, 14)}
      className="w-10 h-10 glass rounded-xl flex items-center justify-center text-slate-700 shadow-lg border-white/40 hover:bg-white transition-all active:scale-95"
      title="Recenter Map"
    >
      <Navigation size={18} />
    </button>
  );
}

export function NearbyOrdersMap() {
  const [orders, setOrders] = useState<any[]>([]);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const { user, profile } = useAuth();

  // Center of Jakarta as default
  const defaultCenter: [number, number] = [-6.2088, 106.8456];

  useEffect(() => {
    if ('geolocation' in navigator) {
      const watchId = navigator.geolocation.watchPosition(
        (position) => {
          setUserLocation([position.coords.latitude, position.coords.longitude]);
        },
        (error) => console.error('Error getting location:', error),
        { enableHighAccuracy: true }
      );
      return () => navigator.geolocation.clearWatch(watchId);
    }
  }, []);

  useEffect(() => {
    if (!user || profile?.role !== 'driver') return;

    const q = query(collection(db, 'orders'), where('status', '==', 'pending'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const pendingOrders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setOrders(pendingOrders);
    });

    return unsubscribe;
  }, [user, profile]);

  const acceptOrder = async (order: any) => {
    if (!user) return;
    setLoadingId(order.id);
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: 'accepted',
        driverId: user.uid,
      });

      // Notify user via API
      try {
        await fetch('/api/notify-user', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: order.userId,
            orderId: order.id,
            serviceType: order.serviceType
          })
        });
      } catch (e) {
        console.error('Notification failed', e);
      }
      
      alert('Order accepted successfully!');
    } catch (error) {
      console.error('Error accepting order:', error);
      alert('Failed to accept order.');
    } finally {
      setLoadingId(null);
    }
  };

  const validOrders = orders.filter(order => 
    order.pickupCoords && 
    typeof order.pickupCoords.lat === 'number' && 
    typeof order.pickupCoords.lng === 'number'
  );

  if (profile?.role !== 'driver') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] glass-card p-8 text-center">
        <XCircle size={48} className="text-rose-500 mb-4" />
        <h2 className="text-xl font-black text-slate-900 mb-2">Access Denied</h2>
        <p className="text-slate-500 text-sm">Only drivers can access the nearby orders map.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-2">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-600 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-blue-600/20">
            <Navigation size={20} />
          </div>
          <div>
            <h2 className="text-xl font-black text-slate-900 tracking-tight leading-none">Nearby Map</h2>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">Real-time Order Discovery</p>
          </div>
        </div>
        <div className="flex items-center gap-2 bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-100">
          <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></div>
          <span className="text-[9px] font-black text-emerald-700 uppercase tracking-wider">
            {validOrders.length} Available
          </span>
        </div>
      </div>

      <div className="relative h-[500px] rounded-[2.5rem] overflow-hidden border border-white/20 shadow-2xl z-0">
        <MapContainer 
          center={userLocation || defaultCenter} 
          zoom={13} 
          style={{ height: '100%', width: '100%' }}
          zoomControl={false}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          
          {userLocation && (
            <>
              <Marker position={userLocation} icon={driverIcon}>
                <Popup>
                  <div className="text-[10px] font-black uppercase tracking-widest text-blue-600">You are here</div>
                </Popup>
              </Marker>
              <RecenterMap position={userLocation} />
            </>
          )}

          {validOrders.map((order) => (
            <Marker 
              key={order.id} 
              position={[order.pickupCoords.lat, order.pickupCoords.lng]}
            >
              <Popup minWidth={240} className="custom-popup">
                <div className="p-1 space-y-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-black text-slate-900 text-sm leading-none mb-1">{order.serviceType}</h3>
                      <p className="text-[9px] font-black text-blue-600 uppercase tracking-widest">
                        {new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(order.price || 0)}
                      </p>
                    </div>
                    <div className="w-8 h-8 bg-slate-50 rounded-xl flex items-center justify-center text-lg shadow-inner">
                      {order.serviceType === 'Ride' ? '🚗' : order.serviceType === 'Courier' ? '📦' : '🍽️'}
                    </div>
                  </div>

                  <div className="space-y-2 py-2 border-y border-slate-100">
                    <div className="flex items-start gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1 flex-shrink-0"></div>
                      <div className="min-w-0">
                        <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Pickup</p>
                        <p className="text-[10px] font-bold text-slate-700 truncate">{order.pickup}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-rose-500 mt-1 flex-shrink-0"></div>
                      <div className="min-w-0">
                        <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Destination</p>
                        <p className="text-[10px] font-bold text-slate-700 truncate">{order.destination}</p>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => acceptOrder(order)}
                    disabled={loadingId === order.id}
                    className="w-full py-2.5 bg-blue-600 text-white rounded-xl text-[9px] font-black uppercase tracking-widest shadow-lg shadow-blue-600/20 hover:bg-blue-500 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {loadingId === order.id ? (
                      <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                    ) : (
                      <CheckCircle2 size={12} />
                    )}
                    {loadingId === order.id ? 'Accepting...' : 'Accept Order'}
                  </button>
                </div>
              </Popup>
            </Marker>
          ))}

          {/* Floating Controls */}
          <div className="absolute top-4 right-4 z-[1000] flex flex-col gap-2">
            <RecenterButton position={userLocation} />
            <div className="w-10 h-10 glass rounded-xl flex items-center justify-center text-slate-700 shadow-lg border-white/40">
              <Info size={18} />
            </div>
          </div>
        </MapContainer>

        {!userLocation && (
          <div className="absolute inset-0 bg-slate-900/10 backdrop-blur-[2px] z-[1001] flex items-center justify-center">
            <div className="glass px-6 py-4 rounded-3xl border border-white/40 shadow-2xl flex items-center gap-4">
              <div className="w-8 h-8 border-4 border-blue-600/20 border-t-blue-600 rounded-full animate-spin"></div>
              <p className="text-xs font-black text-slate-900 uppercase tracking-widest">Locating Driver...</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
