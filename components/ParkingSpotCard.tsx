import React, { useEffect, useState } from 'react';
import { Car, Clock, AlertTriangle, CheckCircle } from 'lucide-react';
import { ParkingSpot, Destination } from '../types';
import { FAST_REPAIR_LIMIT_MS } from '../constants';

interface ParkingSpotCardProps {
  spot: ParkingSpot;
  onClick: () => void;
  onClear: (e: React.MouseEvent) => void;
  isDimmed?: boolean;
  isHighlighted?: boolean;
}

export const ParkingSpotCard: React.FC<ParkingSpotCardProps> = ({ 
  spot, 
  onClick, 
  onClear,
  isDimmed = false,
  isHighlighted = false
}) => {
  const [isOverdue, setIsOverdue] = useState(false);

  // Check for Fast Repair overdue status every second
  useEffect(() => {
    if (!spot.isOccupied || spot.destination !== Destination.FAST_REPAIR || !spot.entryTime) {
      setIsOverdue(false);
      return;
    }

    const checkTime = () => {
      const now = Date.now();
      setIsOverdue(now - (spot.entryTime as number) > FAST_REPAIR_LIMIT_MS);
    };

    // Initial check
    checkTime();

    // Interval check
    const interval = setInterval(checkTime, 1000);
    return () => clearInterval(interval);
  }, [spot]);

  // Determine visual state
  let cardClasses = "relative flex flex-col justify-between p-4 h-40 rounded-xl border-2 cursor-pointer transition-all shadow-sm ";
  
  // Handle Search Highlighting/Dimming
  if (isDimmed) {
    cardClasses += "opacity-25 grayscale scale-95 ";
  } else if (isHighlighted) {
    cardClasses += "scale-105 shadow-xl ring-4 ring-indigo-400 z-10 ";
  } else {
    cardClasses += "hover:shadow-md ";
  }

  let icon = <Car className="w-8 h-8 opacity-50" />;
  let statusText = "Empty";
  let statusColor = "text-gray-500";

  if (!spot.isOccupied) {
    cardClasses += "bg-gray-50 border-gray-200 hover:border-indigo-300 hover:bg-indigo-50";
  } else {
    if (spot.destination === Destination.AOFF) {
      // AOFF: Blinks Blue
      cardClasses += "bg-blue-50 border-blue-500 animate-[pulse_3s_ease-in-out_infinite]";
      // If highlighted, we already added a ring, so verify conflict
      if (!isHighlighted) cardClasses += " ring-2 ring-blue-200";
      
      icon = <CheckCircle className="w-8 h-8 text-blue-600" />;
      statusText = "AOFF";
      statusColor = "text-blue-700";
    } else if (spot.destination === Destination.OFFLINE) {
      // Offline: Static Orange/Grey
      cardClasses += "bg-orange-50 border-orange-400";
      icon = <AlertTriangle className="w-8 h-8 text-orange-500" />;
      statusText = "Offline";
      statusColor = "text-orange-700";
    } else if (spot.destination === Destination.FAST_REPAIR) {
      // Fast Repair: Normal until overdue, then Blinks Red
      statusText = "Fast Repair";
      if (isOverdue) {
        cardClasses += "bg-red-100 border-red-600 animate-[pulse_1.5s_ease-in-out_infinite]";
        if (!isHighlighted) cardClasses += " ring-2 ring-red-400";
        icon = <Clock className="w-8 h-8 text-red-600" />;
        statusColor = "text-red-700 font-bold";
      } else {
        cardClasses += "bg-yellow-50 border-yellow-400";
        icon = <Clock className="w-8 h-8 text-yellow-600" />;
        statusColor = "text-yellow-700";
      }
    }
  }

  return (
    <div onClick={onClick} className={cardClasses}>
      <div className="flex justify-between items-start">
        <span className="font-bold text-lg text-gray-700">#{spot.id}</span>
        {spot.isOccupied && (
          <button 
            onClick={onClear} 
            className="text-xs bg-white/90 hover:bg-red-50 hover:text-red-600 text-gray-700 border border-gray-300 px-2 py-1 rounded shadow-sm z-20 font-medium transition-colors"
            title="Release Spot"
          >
            Deallocate
          </button>
        )}
      </div>

      <div className="flex flex-col items-center justify-center flex-grow">
        {icon}
        <span className={`mt-2 font-medium ${statusColor}`}>{statusText}</span>
      </div>

      {spot.isOccupied && (
        <div className="mt-2 text-xs text-center border-t border-black/10 pt-2 w-full">
           <div className="font-mono font-bold truncate">
             {isHighlighted ? <span className="bg-yellow-200 text-black px-1 rounded">{spot.vin}</span> : spot.vin}
           </div>
           <div className="text-gray-500 text-[10px] uppercase">{new Date(spot.entryTime || 0).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</div>
        </div>
      )}
    </div>
  );
};