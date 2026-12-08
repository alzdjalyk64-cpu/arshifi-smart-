import {
  FaScaleBalanced, FaCar, FaBolt, FaDroplet, FaWifi, FaBuildingColumns, FaHouse, FaHandshake, FaUser, FaLandmark,
  FaFileInvoice, FaFileMedical, FaShieldHalved, FaPassport, FaBriefcase, FaStore, FaPercent, FaGraduationCap,
  FaTrafficLight, FaTag, FaCoins, FaPlane, FaStamp, FaKey, FaReceipt, FaFolder, FaHourglassHalf, FaStar, FaHeart,
  FaUsers, FaScrewdriverWrench, FaPhone, FaCamera, FaBook, FaGift, FaGlobe, FaLock, FaCartShopping, FaBuilding,
  FaTruck, FaShip, FaTree,
} from 'react-icons/fa6';
import type { IconType } from 'react-icons';

export const FOLDER_ICONS: Record<string, IconType> = {
  scale: FaScaleBalanced, car: FaCar, bolt: FaBolt, droplet: FaDroplet, wifi: FaWifi, bank: FaBuildingColumns,
  house: FaHouse, handshake: FaHandshake, user: FaUser, landmark: FaLandmark, invoice: FaFileInvoice,
  medical: FaFileMedical, shield: FaShieldHalved, passport: FaPassport, briefcase: FaBriefcase, store: FaStore,
  percent: FaPercent, graduation: FaGraduationCap, traffic: FaTrafficLight, tag: FaTag, coins: FaCoins,
  plane: FaPlane, stamp: FaStamp, key: FaKey, receipt: FaReceipt, folder: FaFolder, hourglass: FaHourglassHalf,
  star: FaStar, heart: FaHeart, family: FaUsers, tools: FaScrewdriverWrench, phone: FaPhone, camera: FaCamera,
  book: FaBook, gift: FaGift, globe: FaGlobe, lock: FaLock, cart: FaCartShopping, building: FaBuilding,
  truck: FaTruck, ship: FaShip, palm: FaTree,
};

export function FolderGlyph({ name, size }: { name: string; size?: number | string }) {
  const I = FOLDER_ICONS[name] || FaFolder;
  return <I size={size} aria-hidden />;
}
