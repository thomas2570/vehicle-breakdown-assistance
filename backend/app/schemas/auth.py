from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserRegister(BaseModel):
    """
    Data required to register a new user.
    """

    full_name: str = Field(
        min_length=2,
        max_length=100,
    )

    email: EmailStr

    phone: str = Field(
        min_length=10,
        max_length=20,
    )

    password: str = Field(
        min_length=8,
        max_length=128,
    )

    role: Literal["customer", "mechanic"] = "customer"


class UserLogin(BaseModel):
    """
    Credentials required for login.
    """

    email: EmailStr

    password: str


class UserResponse(BaseModel):
    """
    Public user information.
    """

    id: int
    full_name: str
    email: EmailStr
    phone: str
    role: str = "customer"
    created_at: datetime | None = None

    model_config = ConfigDict(
        from_attributes=True,
    )


class TokenResponse(BaseModel):
    """
    JWT authentication response.
    """

    access_token: str
    token_type: str = "bearer"
    user: UserResponse | None = None
    provider_id: int | None = None