package commerce

// P1 scaffold: entitlement catalog and Space ID marketplace hooks.
// No PSP charges are processed here — Free mesh must never import this package.

type ProductID string

const (
	ProductFree ProductID = "FREE"
	ProductPlus ProductID = "PLUS"
	ProductPro  ProductID = "PRO"
)

type Entitlement struct {
	ProductID         ProductID
	VideoMaxHeight    int
	PrivateSpaceLimit int
	OwnOpenSpaceLimit int
}

func DefaultFor(product ProductID) Entitlement {
	switch product {
	case ProductPlus:
		return Entitlement{ProductID: ProductPlus, VideoMaxHeight: 720, PrivateSpaceLimit: 3, OwnOpenSpaceLimit: 3}
	case ProductPro:
		return Entitlement{ProductID: ProductPro, VideoMaxHeight: 1080, PrivateSpaceLimit: 10, OwnOpenSpaceLimit: 10}
	default:
		return Entitlement{ProductID: ProductFree, VideoMaxHeight: 480, PrivateSpaceLimit: 1, OwnOpenSpaceLimit: 1}
	}
}

type SpaceIDOffer struct {
	SpaceID  string
	Tier     string
	PriceUSD int
}

// ReserveSpaceID is a no-op placeholder for PSP hold → assign workflow.
func ReserveSpaceID(userID string, offer SpaceIDOffer) (reservationID string, err error) {
	_ = userID
	_ = offer
	return "", ErrPaymentsNotEnabled
}

var ErrPaymentsNotEnabled = errPayments("psp checkout not enabled in P0")

type errPayments string

func (e errPayments) Error() string { return string(e) }
