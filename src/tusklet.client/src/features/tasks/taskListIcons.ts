import BuildOutlined from "@mui/icons-material/BuildOutlined";
import CalendarTodayOutlined from "@mui/icons-material/CalendarTodayOutlined";
import CodeOutlined from "@mui/icons-material/CodeOutlined";
import FavoriteBorderOutlined from "@mui/icons-material/FavoriteBorderOutlined";
import FitnessCenterOutlined from "@mui/icons-material/FitnessCenterOutlined";
import FlightTakeoffOutlined from "@mui/icons-material/FlightTakeoffOutlined";
import HomeOutlined from "@mui/icons-material/HomeOutlined";
import LightbulbOutlined from "@mui/icons-material/LightbulbOutlined";
import SavingsOutlined from "@mui/icons-material/SavingsOutlined";
import SchoolOutlined from "@mui/icons-material/SchoolOutlined";
import ShoppingCartOutlined from "@mui/icons-material/ShoppingCartOutlined";
import WorkOutlineOutlined from "@mui/icons-material/WorkOutlineOutlined";

export const taskListIcons = [
  { id: "Home", Icon: HomeOutlined },
  { id: "Work", Icon: WorkOutlineOutlined },
  { id: "Shopping", Icon: ShoppingCartOutlined },
  { id: "Travel", Icon: FlightTakeoffOutlined },
  { id: "Fitness", Icon: FitnessCenterOutlined },
  { id: "Study", Icon: SchoolOutlined },
  { id: "Ideas", Icon: LightbulbOutlined },
  { id: "Calendar", Icon: CalendarTodayOutlined },
  { id: "Tools", Icon: BuildOutlined },
  { id: "Heart", Icon: FavoriteBorderOutlined },
  { id: "Finance", Icon: SavingsOutlined },
  { id: "Code", Icon: CodeOutlined },
] as const;

export type TaskListIcon = (typeof taskListIcons)[number]["id"];
