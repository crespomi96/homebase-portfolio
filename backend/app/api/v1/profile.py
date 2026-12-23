"""Profile REST router under /api/v1/profile."""

from fastapi import APIRouter, Depends
from app.schemas.profile import Profile
from app.services.portfolio_service import PortfolioService, get_portfolio_service

router = APIRouter(prefix="/profile", tags=["profile"])


@router.get(
    "",
    response_model=Profile,
    summary="Fetch owner profile and About Me metadata",
)
def get_profile(
    service: PortfolioService = Depends(get_portfolio_service),
) -> Profile:
    """Return the structured portfolio profile backing Home and About Me."""
    return service.get_profile()
