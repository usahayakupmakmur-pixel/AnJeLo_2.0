import React, { useEffect } from 'react';
import { db, collection, query, where, onSnapshot, updateDoc, doc, arrayUnion } from '../firebase';
import { useAuth } from './AuthContext';

export function DriverTracking() {
  const { user, profile } = useAuth();

  useEffect(() => {
    if (!user || !profile || profile.role !== 'driver') return;

    // Listen for active orders for this driver
    const q = query(
      collection(db, 'orders'),
      where('driverId', '==', user.uid),
      where('status', 'in', ['accepted', 'in-progress'])
    );

    let watchId: number | null = null;
    let activeOrderId: string | null = null;

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const activeOrder = snapshot.docs[0]; // Assume one active order at a time for simplicity
      
      if (activeOrder) {
        const newOrderId = activeOrder.id;
        
        // If the active order changed or tracking isn't started yet
        if (newOrderId !== activeOrderId) {
          if (watchId !== null) {
            navigator.geolocation.clearWatch(watchId);
            watchId = null;
          }
          activeOrderId = newOrderId;
          startTracking(newOrderId);
        }
      } else {
        // No active order, stop tracking
        if (watchId !== null) {
          navigator.geolocation.clearWatch(watchId);
          watchId = null;
        }
        activeOrderId = null;
      }
    });

    const startTracking = (orderId: string) => {
      if ('geolocation' in navigator) {
        let lastUpdateTime = 0;
        const UPDATE_INTERVAL = 5000; // 5 seconds

        watchId = navigator.geolocation.watchPosition(
          async (position) => {
            const now = Date.now();
            if (now - lastUpdateTime < UPDATE_INTERVAL) return;
            
            const { latitude, longitude } = position.coords;
            const timestamp = new Date().toISOString();
            
            lastUpdateTime = now;
            
            try {
              await updateDoc(doc(db, 'orders', orderId), {
                driverLocation: {
                  lat: latitude,
                  lng: longitude,
                  updatedAt: timestamp
                },
                locationHistory: arrayUnion({
                  lat: latitude,
                  lng: longitude,
                  timestamp: timestamp
                })
              });
            } catch (err) {
              console.error('Failed to update driver location:', err);
            }
          },
          (err) => console.error('Geolocation error:', err),
          { enableHighAccuracy: true, timeout: 5000, maximumAge: 0 }
        );
      }
    };

    return () => {
      unsubscribe();
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, [user, profile]);

  return null; // This component doesn't render anything
}
