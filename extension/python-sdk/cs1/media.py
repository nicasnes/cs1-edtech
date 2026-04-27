"""Base media class for extensible media types."""

from abc import ABC, abstractmethod
from typing import Optional


class Media(ABC):
    """Abstract base class for all media types (images, audio, etc.)."""

    @abstractmethod
    def show(self, title: Optional[str] = None) -> None:
        """Display the media in VSCode."""
        pass

    @abstractmethod
    def save(self, path: str) -> None:
        """Save the media to a file."""
        pass
