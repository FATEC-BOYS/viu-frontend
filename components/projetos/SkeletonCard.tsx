import { CardContent, CardHeader } from "@/components/ui/card";
import StitchedCard from "@/components/atoms/StitchedCard";

export default function SkeletonCard() {
  return (
    <StitchedCard className="animate-pulse">
      <CardHeader className="pb-3">
        <div className="h-5 w-2/3 rounded-full bg-lilac-soft" />
        <div className="mt-2 h-4 w-1/3 rounded-full bg-pink-soft" />
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="h-3 w-full rounded-full bg-mint-soft" />
        <div className="h-3 w-2/3 rounded-full bg-butter-soft" />
        <div className="h-8 w-full rounded-full bg-lilac-soft" />
      </CardContent>
    </StitchedCard>
  );
}
