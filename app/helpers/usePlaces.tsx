import { useQuery } from "@tanstack/react-query";
import { postAddressLocate } from "../endpoints/address/locate_POST.schema";

/** Usable addresses (at least a few characters), at most 20. */
export const placeList = (addresses: string[]) => addresses.filter((a) => a.trim().length >= 4).slice(0, 20);

/**
 * Where addresses are on the map, in the same order as `placeList(addresses)`. Shared by the map
 * and its Street View buttons (one request, cached).
 */
export function usePlaces(addresses: string[]) {
  const list = placeList(addresses);
  const q = useQuery({
    queryKey: ["places", list],
    queryFn: () => postAddressLocate({ addresses: list }),
    enabled: list.length > 0,
    staleTime: 30 * 60_000,
    refetchInterval: (x) => (x.state.data?.pending ? 4000 : false),
  });
  /** The spot for an address, or null if it isn't on the map (yet). */
  const at = (address: string) => {
    const i = list.indexOf(address);
    return i >= 0 ? q.data?.at[i] ?? null : null;
  };
  return { list, query: q, at };
}
